import re
import time
import argparse
import os
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta
from pathlib import Path
from uuid import uuid4
from pydantic import BaseModel, ConfigDict
from .analysis import eligibility, classify, labels, norm, skills, status, enrich
from .queueing import elapsed, schedule, renewal, renew
from .responses import aggregate, identity, migrate_responses, observe, reset as reset_response
from .content import fields, excerpt
from .technology import evidence
from .migration import pending, recover, targets
from .storage import read, write, age, now, settings
from .guidelines import enrich_guidelines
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
    author_association: str | None = None


def inventory_item(raw, project, previous, at):
    r = Record.model_validate(raw)
    names = [x["name"] for x in r.labels]
    normalized = set(map(norm, names))
    program, excluded = eligibility(names, project["full"])
    reuse = (
        previous
        and not pending(previous)
        and previous.get("updated") == r.updated_at
        and previous.get("title") == r.title
        and previous.get("labels") == names
        and previous.get("skillSources") is not None
        and excerpt(r.body) == (previous["description"], previous.get("truncated"))
    )
    content = (
        {k: previous[k] for k in ("description", "preview", "descriptionVersion", "truncated")}
        if reuse
        else fields(raw)
    )
    body = content["description"]
    level, reason = classify(names, project["full"], body)
    provenance = previous["skillSources"] if reuse else evidence(r.title, r.body, names)
    issue = dict(
        id=r.id,
        _stateAt=at,
        _author=identity(raw),
        _association=r.author_association,
        repo=project["id"],
        number=r.number,
        title=r.title,
        state="open",
        url=project["url"] + "/issues/" + str(r.number),
        created=r.created_at,
        updated=r.updated_at,
        **content,
        comments=r.comments,
        labels=names,
        locked=r.locked,
        program=program,
        excluded=excluded,
        invited="help wanted" in normalized,
        assignees=[a["login"] for a in r.assignees],
        skillLabels=skills(" ".join(names)),
        skills=list(provenance),
        skillSources=provenance,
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
    instruction = labels.get("projectInstructions", {}).get(project["full"], {}).get(str(r.number))
    if (
        instruction
        and instruction.startswith(project["url"] + "/")
        and re.fullmatch(r"https://github.com/[\w./%#-]+", instruction)
    ):
        issue["instruction"] = instruction
    if previous:
        previous = previous.copy()
        previous.pop("instruction", None)
        if "instruction" in issue:
            previous["instruction"] = instruction
        if not r.assignees:
            issue["unassigned"] = at if previous["assignees"] else previous.get("unassigned")
        if all(
            previous.get(k) == issue[k]
            for k in ("updated", "repo", "url", "assignees", "comments", "blocked", "labels", "locked")
        ):
            if any(previous.get(k) != issue[k] for k in ("_author", "_association")):
                reset_response(previous)
            return {
                **previous,
                **{
                    k: issue[k]
                    for k in (
                        "_stateAt",
                        "_author",
                        "_association",
                        "checked",
                        "skills",
                        "skillLabels",
                        "skillSources",
                        "locked",
                        "difficulty",
                        "reason",
                        *content,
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
    recovered = recover(state.get("issues", []))
    migrate_responses(state.get("issues", []), at, client.deadline)
    spare = max(0, client.budget - client.count - len(projects) - settings["pages"])
    reconcile = targets(previous, spare)
    causes = Counter()
    expired = set()
    migrated_projects = 0
    # Rules are versioned so an incremental run applies new mappings to
    # cached records as well. Re-check potentially affected green badges.
    migrate = state.get("ruleVersion") != 6
    if not isinstance(state.get("checkpoints"), dict):
        state["checkpoints"] = {}
    checkpoints = state["checkpoints"]
    offsets = state.get("fairOffsets")
    if not isinstance(offsets, dict):
        offsets = {}
    offsets = {k: v for k, v in offsets.items() if type(v) is int and v >= 0}
    reused = renewed = errors = cooling = 0
    for key in list(checkpoints):
        if key not in {str(p["id"]) for p in projects}:
            del checkpoints[key]
    closed = state.setdefault("closed", {})
    failed, queues, issues = [], [], {}
    early = []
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
            remaining = client.budget - client.count
            if client.remaining is not None:
                remaining = min(remaining, client.remaining - settings["reserve"])
            # Only advance the scheduled full scan with spare inventory capacity.
            if p["id"] in reconcile and remaining >= len(projects) - scanned + settings["pages"]:
                cp = {}
                migrated_projects += 1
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
            plan = renewal(item, at)
            if item["stale"] or (plan and plan[0] <= 0):
                if item["complete"] and not item["stale"]:
                    expired.add(item["id"])
                item.setdefault("_pending", at)
                if elapsed(item.get("_pending"), at) >= 1e9:
                    item["_pending"] = at
                # Repeated, unchanged count disagreements cannot be resolved by
                # repeating the same two lists every cycle. Updated inventory
                # resets this state through inventory_item.
                if (
                    item.get("_repeatMismatch")
                    and elapsed(item.get("lastFailure"), at) * 24 < settings["mismatchRetryHours"]
                ):
                    cooling += 1
                elif not item["stale"]:
                    partial = plan[1]
                    queue.append(
                        {**item, "priority": item["status"] == "LIKELY_AVAILABLE", "partial": partial}
                    )
                status(item, False, [], at)
                item["competition"] = None
            else:
                if item["comments"] == 0 and item.get("_responsePending"):
                    observe(item, [], at)
                if plan:
                    early.append((plan[0], item["id"], p["full"], plan[1]))
                reused += 1
            issues[item["id"]] = item
        queues.append((p["full"], deque(schedule(queue, at, offsets.get(key, 1)))))
    offsets_copy = {str(p["id"]): offsets.get(str(p["id"]), 1) for p in projects}
    state["fairOffsets"] = offsets = offsets_copy
    if not scanned and failed:
        raise Failure("no successful scans")
    by_id = {p["id"]: p for p in projects}
    # Only spend spare capacity on fresh records. Keep their original
    # evidence intact if a limit prevents starting the check.
    early.sort(reverse=True)
    attempts = 0
    while (
        (early or any(q for _, q in queues))
        and time.monotonic() < client.deadline
        and attempts < settings["candidates"]
        and client.count < client.budget
        and (client.remaining is None or client.remaining > settings["reserve"])
    ):
        if not any(q for _, q in queues):
            _, issue_id, full, partial = early.pop()
            candidate = {**issues[issue_id], "_pending": at, "partial": partial}
            queues = [(full, deque([candidate]))]
        for full, queue in queues:
            if (
                time.monotonic() >= client.deadline
                or client.count >= client.budget
                or (client.remaining is not None and client.remaining <= settings["reserve"])
            ):
                break
            if not queue or attempts >= settings["candidates"]:
                continue
            item = queue.popleft()
            item.pop("priority", None)
            attempts += 1
            key = str(item["repo"])
            proactive = issues[item["id"]]["complete"]
            if proactive:
                reused -= 1
            else:
                offsets[key] = (offsets[key] + 1) % settings["fairEvery"]
            try:
                retry = bool(item.get("_retryState"))
                item["_stage"] = "pull"
                if item.pop("partial"):
                    renew(client, item, full, at)
                    renewed += 1
                else:
                    item["_stage"] = "inventory"
                    state_age = elapsed(item.get("_stateAt"), at) * 24
                    if retry or state_age >= settings["issueHours"] - (8 if proactive else 0):
                        current, _ = client.get(f"/repos/{full}/issues/{item['number']}")
                        if current["id"] != item["id"] or "pull_request" in current:
                            raise Failure("issue identity changed")
                        if current["state"] == "closed":
                            closed[str(item["id"])] = current.get("closed_at") or at
                            issues.pop(item["id"], None)
                            continue
                        if current["state"] != "open":
                            raise Failure("invalid issue state")
                        since = item["_pending"]
                        item = inventory_item(current, by_id[item["repo"]], item, at)
                        item["_pending"] = since
                        item.pop("_retryState", None)
                        fallback = item.copy()
                        status(fallback, False, [], at)
                        fallback["competition"] = None
                        issues[item["id"]] = fallback
                    enrich(client, item, full, at)
                item.pop("_stage", None)
                item.pop("_retryState", None)
                item.pop("_pending", None)
                item.pop("lastFailure", None)
                item.pop("_repeatMismatch", None)
                issues[item["id"]] = item
            except (Failure, ValueError, KeyError, TypeError) as e:
                if proactive:
                    fallback = issues[item["id"]]
                    fallback["_pending"] = at
                    status(fallback, False, [], at)
                    fallback["competition"] = None
                errors += 1
                causes[item.get("_stage", "inventory")] += 1
                if str(e) in {"comment count changed", "assignment changed"} and item["id"] in issues:
                    issues[item["id"]]["_retryState"] = True
                    issues[item["id"]]["_repeatMismatch"] = retry
                if client.count < client.budget and item["id"] in issues:
                    issues[item["id"]]["lastFailure"] = at
                log(issue=item["id"], error=str(e) if isinstance(e, Failure) else type(e).__name__)
    stars = project_stars(client)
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
    if not any(q for _, q in queues) and not early:
        enrich_guidelines(client, [p for p in projects if p["full"] not in failed], state, at)
    for key in issues:
        closed.pop(str(key), None)
    aggregate(projects, issues.values(), at)
    checked = sum(i["complete"] for i in issues.values())
    if not failed and checked == len(issues) and not state["warning"] and not state.get("unavailable"):
        state["lastComplete"] = at
    state.update(
        ruleVersion=6,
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
        recovered=recovered,
        migrationScans=migrated_projects,
        failuresByStage=dict(causes),
        cooling=cooling,
        expired=sum(i["id"] in expired and not i["complete"] for i in issues.values()),
        assigned=sum(bool(i["assignees"]) for i in issues.values()),
        partial=sum(not i["complete"] and bool(i.get("verified")) for i in issues.values()),
        available=sum(i["complete"] and i["status"] == "LIKELY_AVAILABLE" for i in issues.values()),
        descriptionsPending=sum(pending(i) for i in issues.values()),
        attempts=attempts,
        prRenewed=renewed,
        checkErrors=errors,
        deferred=sum(len(q) for _, q in queues),
        stale=sum(bool(i["stale"]) for i in issues.values()),
        stopReason=(
            "runtime limit"
            if time.monotonic() >= client.deadline
            else "request cap"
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
    parser.add_argument("--dry-run-migration", action="store_true")
    args = parser.parse_args()
    if args.dry_run_migration:
        records = read("state/current.json", {}).get("issues", [])
        legacy = sum(pending(i) for i in records)
        restored = recover(records)
        pending_repos = {i["repo"] for i in records if pending(i)}
        counts = Counter(i["repo"] for i in records if i["repo"] in pending_repos)
        log(
            indexed=len(records),
            alreadyMigrated=len(records) - legacy,
            legacy=legacy,
            recoverable=restored,
            regeneratedInMemory=restored,
            needsInventory=legacy - restored,
            unresolved=legacy - restored,
            estimatedListRequests=sum((n + 99) // 100 for n in counts.values()),
            estimatedExtraPages=sum((n - 1) // 100 for n in counts.values()),
        )
        return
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
