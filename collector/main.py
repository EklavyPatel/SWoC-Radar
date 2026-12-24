import re
import argparse
import os
from collections import defaultdict, deque
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from pydantic import BaseModel, ConfigDict
from .analysis import eligibility, classify, labels, norm, skills, status, enrich
from .queueing import elapsed, schedule, pr_due, renew
from .responses import aggregate
from .content import excerpt, searchable
from .storage import read, write, age, now, settings
from .registry import registry, normalize
from .github_client import Client, Failure, log


class Record(BaseModel):
    model_config = ConfigDict(extra="ignore", strict=True)
    id: int
    number: int
    title: str
    body: str | None
    comments: int
    assignees: list[dict]
    labels: list[dict]
    created_at: str
    updated_at: str
    locked: bool
    state: str
    user: dict | None = None


def inventory_item(raw, project, previous, at):
    r = Record.model_validate(raw)
    names = [x["name"] for x in r.labels]
    normalized = set(map(norm, names))
    program, excluded = eligibility(names, project["full"])
    body, truncated = excerpt(r.body)
    level, reason = classify(names, project["full"], body)
    specific = list(
        dict.fromkeys(skills(" ".join(names)) + skills(r.title + " " + searchable(r.body or "")))
    )
    issue = dict(
        id=r.id,
        _stateAt=at,
        _author=(r.user or {}).get("id"),
        repo=project["id"],
        number=r.number,
        title=r.title,
        state="open",
        url=project["url"] + "/issues/" + str(r.number),
        created=r.created_at,
        updated=r.updated_at,
        description=body,
        truncated=truncated,
        comments=r.comments,
        labels=names,
        locked=r.locked,
        program=program,
        excluded=excluded,
        invited="help wanted" in normalized,
        assignees=[a["login"] for a in r.assignees],
        skillLabels=skills(" ".join(names)),
        skills=specific,
        difficulty=level,
        reason=reason,
        checked=at,
        stale=False,
        blocked=bool(r.locked or excluded or normalized.intersection(labels["blocked"])),
        activity=r.created_at,
        verified=None,
        competition=None,
        unassigned=None,
    )
    if previous:
        if not r.assignees:
            issue["unassigned"] = at if previous["assignees"] else previous.get("unassigned")
        if all(
            previous.get(k) == issue[k]
            for k in ("updated", "repo", "url", "assignees", "comments", "blocked", "labels")
        ):
            return {
                **previous,
                **{
                    k: issue[k]
                    for k in (
                        "_stateAt",
                        "_author",
                        "checked",
                        "skills",
                        "skillLabels",
                        "difficulty",
                        "reason",
                        "description",
                        "truncated",
                        "program",
                        "excluded",
                    )
                },
                "stale": False,
            }
    status(issue, False, [], at)
    return issue


def scan(client, project, old, checkpoint, at):
    if not isinstance(checkpoint, dict) or elapsed(checkpoint.get("at"), at) >= settings["fullDays"]:
        checkpoint = {}
    full = elapsed(checkpoint.get("full"), at) >= settings["fullDays"]
    query = (
        {"state": "open", "sort": "created", "direction": "asc"}
        if full
        else {
            "state": "all",
            "since": (datetime.fromisoformat(checkpoint["at"]) - timedelta(minutes=5)).isoformat(),
        }
    )
    rows = client.pages("/repos/" + project["full"] + "/issues", **query)
    result = {} if full else old.copy()
    closed = {}
    for raw in rows:
        if "pull_request" in raw:
            continue
        key = raw["id"]
        if raw["state"] == "closed":
            result.pop(key, None)
            closed[str(key)] = raw.get("closed_at") or at
        elif raw["state"] == "open":
            result[key] = inventory_item(raw, project, old.get(key), at)
            closed.pop(str(key), None)
        else:
            raise Failure("invalid issue state")
    return result, closed, dict(at=at, full=at if full else checkpoint["full"])


def project_stars(client):
    if os.getenv("GITHUB_REPOSITORY") != "EklavyPatel/SWoC-Radar":
        return None
    try:
        repo, _ = client.get("/repos/EklavyPatel/SWoC-Radar")
        count = repo.get("stargazers_count")
        if type(count) is int and count >= 0 and repo.get("full_name") == "EklavyPatel/SWoC-Radar":
            return count
    except Failure:
        pass
    return None


def collect(client, state, args, at):
    projects = registry(client, state, at, args)
    if not projects:
        raise Failure(state["warning"] or "empty registry")
    previous = defaultdict(dict)
    for record in state.get("issues", []):
        previous[record["repo"]][record["id"]] = record
    # Rules are versioned so an incremental run applies new mappings to
    # cached records as well. Re-check potentially affected green badges.
    migrate = state.get("ruleVersion") != 4
    if not isinstance(state.get("checkpoints"), dict):
        state["checkpoints"] = {}
    checkpoints = state["checkpoints"]
    offsets = state.get("fairOffsets")
    if not isinstance(offsets, dict):
        offsets = {}
    offsets = {k: v for k, v in offsets.items() if type(v) is int and v >= 0}
    reused = renewed = errors = 0
    for key in list(checkpoints):
        if key not in {str(p["id"]) for p in projects}:
            del checkpoints[key]
    closed = state.setdefault("closed", {})
    failed, queues, issues = [], [], {}
    cursor = state.get("cursor", 0)
    start = cursor % len(projects) if type(cursor) is int else 0
    scanned = 0
    for p in projects[start:] + projects[:start]:
        p["skills"] = list(dict.fromkeys(skills(" ".join(p["stack"])) + skills(p["language"])))
        if not p["active"]:
            checkpoints.pop(str(p["id"]), None)
            continue
        key = str(p["id"])
        old = previous[p["id"]]
        cp = checkpoints.get(key, {})
        if not isinstance(cp, dict):
            cp = {}
            checkpoints.pop(key, None)
        try:
            rows, removed, checkpoints[key] = scan(client, p, old, cp, at)
            closed.update(removed)
            scanned += 1
        except (Failure, ValueError, KeyError, TypeError) as e:
            failed.append(p["full"])
            log(repository=p["full"], error=str(e) if isinstance(e, Failure) else type(e).__name__)
            rows = old
            for item in rows.values():
                item["stale"] = True
        if p["full"] not in failed:
            for item in rows.values():
                item.update(stale=False, checked=at)
        p["scanned"] = checkpoints.get(key, {}).get("at")
        queue = []
        for item in rows.values():
            if migrate:
                item["program"], item["excluded"] = eligibility(item["labels"], p["full"])
                if item["excluded"]:
                    item["blocked"] = True
                    status(
                        item,
                        item["complete"],
                        [
                            (e["kind"], e["url"], e["at"], e["text"].endswith(" (draft)"))
                            for e in item["evidence"]
                            if e["kind"] not in {"blocked", "assigned", "work_label", "missing", "clear"}
                        ],
                        at,
                    )
                item["difficulty"], item["reason"] = classify(
                    item["labels"], p["full"], item["description"]
                )
            item.setdefault("_stateAt", item.get("verified") or at)
            state_due = elapsed(item.get("_stateAt"), at) * 24 >= settings["issueHours"]
            due = (
                state_due
                or not item["complete"]
                or elapsed(item.get("verified"), at) * 24 >= settings["evidenceHours"]
            )
            partial = not due and pr_due(item, at)
            if item["stale"] or due or partial:
                item.setdefault("_pending", at)
                if elapsed(item.get("_pending"), at) >= 1e9:
                    item["_pending"] = at
                if not item["stale"]:
                    queue.append(
                        {**item, "priority": item["status"] == "LIKELY_AVAILABLE", "partial": partial}
                    )
                status(item, False, [], at)
                item["competition"] = None
            else:
                reused += 1
            issues[item["id"]] = item
        queues.append((p["full"], deque(schedule(queue, at, offsets.get(key, 1)))))
    offsets_copy = {str(p["id"]): offsets.get(str(p["id"]), 1) for p in projects}
    state["fairOffsets"] = offsets = offsets_copy
    if not scanned and failed:
        raise Failure("no successful scans")
    by_id = {p["id"]: p for p in projects}
    stars = project_stars(client)
    attempts = 0
    while (
        any(q for _, q in queues)
        and attempts < settings["candidates"]
        and client.count < client.budget
        and (client.remaining is None or client.remaining > settings["reserve"])
    ):
        for full, queue in queues:
            if client.count >= client.budget or (
                client.remaining is not None and client.remaining <= settings["reserve"]
            ):
                break
            if not queue or attempts >= settings["candidates"]:
                continue
            item = queue.popleft()
            item.pop("priority", None)
            attempts += 1
            key = str(item["repo"])
            offsets[key] = (offsets[key] + 1) % settings["fairEvery"]
            try:
                if item.pop("partial"):
                    renew(client, item, full, at)
                    renewed += 1
                else:
                    if elapsed(item.get("_stateAt"), at) * 24 >= settings["issueHours"]:
                        current, _ = client.get(f"/repos/{full}/issues/{item['number']}")
                        if current["id"] != item["id"] or "pull_request" in current:
                            raise Failure("issue identity changed")
                        if current["state"] == "closed":
                            closed[str(item["id"])] = current.get("closed_at") or at
                            issues.pop(item["id"], None)
                            continue
                        if current["state"] != "open":
                            raise Failure("invalid issue state")
                        item = inventory_item(current, by_id[item["repo"]], item, at)
                        fallback = item.copy()
                        status(fallback, False, [], at)
                        fallback["competition"] = None
                        issues[item["id"]] = fallback
                    enrich(client, item, full, at)
                item.pop("_pending", None)
                item.pop("lastFailure", None)
                issues[item["id"]] = item
            except (Failure, ValueError, KeyError, TypeError) as e:
                errors += 1
                if client.count < client.budget and item["id"] in issues:
                    issues[item["id"]]["lastFailure"] = at
                log(issue=item["id"], error=str(e) if isinstance(e, Failure) else type(e).__name__)
    # Optional community links have lower priority than issue evidence.
    for p in sorted(projects, key=lambda r: r.get("guideChecked", ""))[: settings["guideChecks"]]:
        if not p["active"] or age(p.get("guideChecked"), at) < 7:
            continue
        try:
            meta, _ = client.get("/repos/" + p["full"] + "/community/profile")
            url = (meta["files"].get("contributing") or {}).get("html_url") or ""
            if url.startswith(p["url"] + "/blob/") and re.fullmatch(
                r"https://github.com/[\w./%-]+", url
            ):
                p["guide"] = url
            else:
                p.pop("guide", None)
            p["guideChecked"] = at
        except (Failure, KeyError, TypeError, AttributeError):
            continue
    for key in issues:
        closed.pop(str(key), None)
    aggregate(projects, issues.values(), at)
    checked = sum(i["complete"] for i in issues.values())
    if not failed and checked == len(issues) and not state["warning"] and not state.get("unavailable"):
        state["lastComplete"] = at
    state.update(
        ruleVersion=4,
        cursor=start + max(1, scanned if failed else 1),
        repos=projects,
        issues=sorted(issues.values(), key=lambda i: i["id"]),
        closed={k: v for k, v in closed.items() if age(v, at) < 60},
    )
    coverage = dict(
        discovered=max(len(projects), state.get("discovered", 0)),
        scanned=scanned,
        indexed=len(issues),
        checked=checked,
        pending=len(issues) - checked,
        failed=failed,
        lastComplete=state.get("lastComplete"),
        warning=state["warning"],
        unavailable=state.get("unavailable", []),
        requests=client.count,
        remaining=client.remaining,
        reused=reused,
        attempts=attempts,
        prRenewed=renewed,
        checkErrors=errors,
        deferred=sum(len(q) for _, q in queues),
        stale=sum(bool(i["stale"]) for i in issues.values()),
        stopReason=(
            "request cap"
            if client.count >= client.budget
            else "quota reserve"
            if client.remaining is not None and client.remaining <= settings["reserve"]
            else "candidate cap"
            if attempts >= settings["candidates"]
            else "queues drained"
        ),
    )
    if stars is not None:
        coverage["stars"] = stars
    run_id = os.getenv("GITHUB_RUN_ID", "")
    event = os.getenv("GITHUB_EVENT_NAME")
    if (
        run_id.isdecimal()
        and event in ("push", "schedule", "workflow_dispatch")
        and os.getenv("GITHUB_REPOSITORY") == "EklavyPatel/SWoC-Radar"
    ):
        coverage["run"] = {"id": run_id, "event": event}
    return dict(
        version=1,
        id=uuid4().hex,
        at=at,
        hours=settings["evidenceHours"],
        prHours=settings["prHours"],
        coverage=coverage,
        repos=projects,
        issues=[
            {k: v for k, v in item.items() if not k.startswith("_") and k != "lastFailure"}
            for item in state["issues"]
        ],
        closed=state["closed"],
    )


def publish(data, state):
    ids = {r["id"] for r in data["repos"] if normalize(r["url"]) == r["full"]}
    if len(ids) != len(data["repos"]) or not ids:
        raise Failure("invalid registry")
    for item in data["issues"]:
        if item["repo"] not in ids or (item["status"] == "LIKELY_AVAILABLE" and not item["complete"]):
            raise Failure("invalid snapshot")
    root = Path("public/data")
    path = root / "snapshots" / (data["id"] + ".json")
    write(path, data)
    if read(path) != data:
        raise Failure("snapshot mismatch")
    write("state/current.json", state)
    write(root / "manifest.json", dict(version=1, id=data["id"]))
    for old in sorted(path.parent.glob("*.json"), key=lambda f: -f.stat().st_mtime)[
        max(1, settings["retention"]) :
    ]:
        if old != path:
            old.unlink()
    for cached in Path("state/cache").glob("*"):
        if datetime.now().timestamp() - cached.stat().st_mtime > 604800:
            cached.unlink()


def main():
    parser = argparse.ArgumentParser()
    for flag in ("manual", "render", "refresh"):
        parser.add_argument("--" + flag, action="store_true")
    parser.add_argument("--urls", type=Path)
    parser.add_argument("--budget", type=int)
    args = parser.parse_args()
    client = Client(args.budget)
    try:
        state = read("state/current.json", {})
        data = collect(client, state, args, now())
        publish(data, state)
        log(**data["coverage"])
    except Failure as e:
        log(error=str(e), requests=client.count)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
