import argparse
import os
from collections import defaultdict, deque
import re
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from pydantic import BaseModel, ConfigDict
from .analysis import classify, labels, norm, skills, clean, status, enrich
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


def inventory_item(raw, project, previous, at):
    r = Record.model_validate(raw)
    names = [x["name"] for x in r.labels]
    normalized = set(map(norm, names))
    program = [s for s in names if norm(s) in labels["program"]]
    excluded = bool(normalized.intersection(labels["excluded"]))
    body = clean(r.body)
    level, reason = classify(names, project["full"], body)
    specific = list(dict.fromkeys(skills(" ".join(names)) + skills(r.title + " " + body)))
    issue = dict(
        id=r.id,
        repo=project["id"],
        number=r.number,
        title=r.title,
        state="open",
        url=project["url"] + "/issues/" + str(r.number),
        created=r.created_at,
        updated=r.updated_at,
        description=" ".join(re.sub("<[^>]+>", "", body).split())[:650],
        comments=r.comments,
        labels=names,
        locked=r.locked,
        program=program,
        excluded=excluded,
        invited="help wanted" in normalized,
        assignees=[a["login"] for a in r.assignees],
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
                **{k: issue[k] for k in ("checked", "skills", "difficulty", "reason")},
                "stale": False,
            }
    status(issue, False, [], at)
    return issue


def scan(client, project, old, checkpoint, at):
    full = age(checkpoint.get("full"), at) >= settings["fullDays"]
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


def candidates(items, at):
    def priority(i):
        return (
            bool(i["assignees"] or i["blocked"]),
            age(i.get("lastFailure"), at) < 0.5,
            not i["program"],
            i["difficulty"] != "Beginner",
            not i["unassigned"],
            not i.get("priority"),
            min(age(i["updated"], at), age(i["created"], at)),
            i["id"],
        )

    return sorted(items, key=priority)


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
    migrate = state.get("ruleVersion") != 3
    checkpoints = state.setdefault("checkpoints", {})
    for key in list(checkpoints):
        if key not in {str(p["id"]) for p in projects}:
            del checkpoints[key]
    closed = state.setdefault("closed", {})
    failed, queues, issues = [], [], {}
    start = state.get("cursor", 0) % len(projects)
    scanned = 0
    for p in projects[start:] + projects[:start]:
        p["skills"] = list(dict.fromkeys(skills(" ".join(p["stack"])) + skills(p["language"])))
        if not p["active"]:
            checkpoints.pop(str(p["id"]), None)
            continue
        key = str(p["id"])
        old = previous[p["id"]]
        cp = checkpoints.get(key, {})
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
                item["difficulty"], item["reason"] = classify(
                    item["labels"], p["full"], item["description"]
                )
                if item["status"] == "LIKELY_AVAILABLE" and (
                    item["comments"] or set(map(norm, item["labels"])).intersection(labels["work"])
                ):
                    item["complete"] = False
            if (
                item["stale"]
                or not item["complete"]
                or age(item["verified"], at) * 24 >= settings["evidenceHours"]
            ):
                was_available = item["status"] == "LIKELY_AVAILABLE"
                status(item, False, [], at)
                item["competition"] = None
                if not item["stale"]:
                    queue.append({**item, "priority": was_available})
            issues[item["id"]] = item
        queues.append((p["full"], deque(candidates(queue, at))))
    if not scanned and failed:
        raise Failure("no successful scans")
    by_id = {p["id"]: p for p in projects}
    stars = project_stars(client)
    attempts = 0
    while (
        any(q for _, q in queues) and attempts < settings["candidates"] and client.count < client.budget
    ):
        for full, queue in queues:
            if not queue or attempts >= settings["candidates"]:
                continue
            item = queue.popleft()
            item.pop("priority", None)
            attempts += 1
            try:
                # The completed overlapping inventory already supplies current
                # fields. Individually recheck expired records on reconciliation.
                if item.get("verified"):
                    current, _ = client.get(f"/repos/{full}/issues/{item['number']}")
                    if current["id"] != item["id"] or "pull_request" in current:
                        raise Failure("issue identity changed")
                    if current["state"] == "closed":
                        closed[str(item["id"])] = current.get("closed_at") or at
                        issues.pop(item["id"], None)
                        continue
                    if current["state"] != "open":
                        raise Failure("invalid state")
                    item = inventory_item(current, by_id[item["repo"]], item, at)
                    issues[item["id"]] = item
                enrich(client, item, full, at)
                item.pop("lastFailure", None)
                issues[item["id"]] = item
            except (Failure, ValueError, KeyError, TypeError) as e:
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
    checked = sum(i["complete"] for i in issues.values())
    if not failed and checked == len(issues) and not state["warning"] and not state.get("unavailable"):
        state["lastComplete"] = at
    state.update(
        ruleVersion=3,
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
        coverage=coverage,
        repos=projects,
        issues=state["issues"],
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
