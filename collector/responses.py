"""Public association observations. No logins or comment bodies in summaries."""

import re
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from pathlib import Path
from statistics import median
from time import monotonic
from pydantic import BaseModel, Field
from .storage import settings, read

team = read("config/availability-v1.json")["team"]


class Summary(BaseModel):
    observedAt: str
    incomplete: int
    missingAuthor: int
    eligible: int = Field(ge=0)
    sampled: int = Field(ge=0)
    responded: int = Field(ge=0)
    minimum: int = Field(ge=10)
    start: str
    end: str
    latest: str | None = None
    medianHours: float | None = None
    rate: float | None = Field(default=None, ge=0, le=1)


MIN_AGE = timedelta(days=2)
VERSION = 2
NON_TEAM = {"NONE", "CONTRIBUTOR", "FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR"}
AUTOMATED = re.compile(
    r"^(?:welcome\b|thanks? (?:you )?for (?:opening|raising|creating)|"
    r"thank you for (?:opening|raising|creating)|automated|this is an automated)",
    re.I,
)


def timestamp(value):
    try:
        dt = datetime.fromisoformat(value)
        return dt.astimezone(UTC) if dt.tzinfo else None
    except (ValueError, TypeError, OverflowError):
        return None


def bot(record):
    user = record.get("user") or {}
    return (
        user.get("type") in ("Bot", "App")
        or str(user.get("login")).lower().endswith("[bot]")
        or record.get("performed_via_github_app") not in (None, False)
    )


def identity(record):
    user = record.get("user") or {}
    uid = user.get("id")
    if (
        type(uid) is not int
        or uid <= 0
        or user.get("login") == "ghost"
        or user.get("type", "User") != "User"
        or bot(record)
    ):
        return None
    return uid


def reset(issue):
    for field in ("_reply", "_latest", "teamReply", "_responseStart"):
        issue.pop(field, None)
    issue.update(_responseVersion=VERSION, _responsePending=True)


def author_known(issue):
    role = issue.get("_association")
    return bool(issue.get("_author") and isinstance(role, str) and (role in team or role in NON_TEAM))


def observe(issue, rows, at):
    """Measure one interaction per issue. A later team comment is a proxy for a reply."""
    reset(issue)
    created, now = timestamp(issue.get("created")), timestamp(at)
    if not author_known(issue) or not created or not now or created > now:
        return
    team_opened = issue["_association"] in team
    author = issue["_author"]
    events = []
    seen = {}
    uncertain = False
    for c in rows:
        key = c.get("id")
        if key is not None:
            if type(key) is not int:
                return
            if key in seen:
                if seen[key] != c:
                    return
                continue
            seen[key] = c
        body = c.get("body")
        if bot(c) or (isinstance(body, str) and (not body.strip() or AUTOMATED.match(body.strip()))):
            continue
        uid = identity(c)
        if uid == author and not team_opened:
            continue
        role = c.get("author_association")
        when = timestamp(c.get("created_at"))
        if (
            not uid
            or not isinstance(body, str)
            or not when
            or not created <= when <= now
            or not isinstance(role, str)
            or (role not in team and role not in NON_TEAM)
        ):
            uncertain = True
            continue
        if uid != author or role in team:
            events.append((when, role in team))

    if "comments" in issue and len(seen) != issue["comments"]:
        return
    start = None if team_opened else created
    replies = []
    for when, member in sorted(events):
        if start is None and not member:
            start = when
        elif member and start and (not team_opened or when > start):
            replies.append(when)
    if uncertain and not replies:
        return
    issue.pop("_responsePending")
    if not start:
        return
    issue["_responseStart"] = start.isoformat()
    if replies:
        issue.update(teamReply=True, _reply=replies[0].isoformat(), _latest=replies[-1].isoformat())
    elif not team_opened or now - start >= MIN_AGE:
        issue["teamReply"] = False


def aggregate(projects, issues, at):
    now = timestamp(at)
    lower = now - timedelta(days=settings["responseDays"])
    upper = now - MIN_AGE
    recent = defaultdict(dict)
    incomplete, missing = defaultdict(int), defaultdict(int)
    for i in issues:
        repo = i["repo"]
        if i.get("_responseVersion") != VERSION:
            reset(i)
        start = timestamp(i.get("_responseStart"))
        if not author_known(i):
            missing[repo] += 1
            continue
        if not i["complete"] or i["stale"] or i.get("_responsePending"):
            incomplete[repo] += 1
            continue
        if not start or not lower <= start <= upper:
            continue
        reply = timestamp(i.get("_reply"))
        latest = timestamp(i.get("_latest"))
        if not i.get("teamReply") and (reply or latest):
            incomplete[repo] += 1
            continue
        if i.get("teamReply") and not (reply and latest and start <= reply <= latest <= now):
            incomplete[repo] += 1
            continue
        # A previously young interaction can mature between scheduled checks.
        i.setdefault("teamReply", False)
        recent[repo][i["id"]] = (start, i["id"], reply, latest)

    for p in projects:
        repo = p["id"]
        sample = sorted(recent[repo].values(), reverse=True)[: settings["responseLimit"]]
        replied = [row for row in sample if row[2]]
        minimum = max(10, settings["responseMinimum"])
        result = Summary(
            observedAt=at,
            incomplete=incomplete[repo],
            missingAuthor=missing[repo],
            eligible=len(recent[repo]),
            sampled=len(sample),
            responded=len(replied),
            minimum=minimum,
            start=lower.date().isoformat(),
            end=upper.date().isoformat(),
        )
        if len(sample) >= minimum:
            result.rate = round(len(replied) / len(sample), 4)
            if replied:
                hours = [(reply - start).total_seconds() / 3600 for start, _, reply, _ in replied]
                result.medianHours = round(median(hours), 1)
                result.latest = max(row[3] for row in replied).isoformat().replace("+00:00", "Z")
        p["response"] = result.model_dump(exclude_none=True)


def migrate_responses(items, at, deadline, folder=Path("state/cache")):
    """One local pass over matching REST records. Missing sources wait for ordinary renewal."""
    pending = {}
    for item in items:
        if item.get("_responseVersion") != VERSION:
            reset(item)
            if item.get("complete") and item.get("url") and timestamp(item.get("updated")):
                pending[item["url"]] = item
    if not pending or not folder.is_dir():
        return
    comments = defaultdict(dict)
    for path in folder.glob("*"):
        if monotonic() >= deadline:
            return
        if not path.is_file() or path.is_symlink():
            continue
        try:
            data = read(path)["data"]
        except (ValueError, KeyError, TypeError, OSError):
            continue
        for raw in data if isinstance(data, list) else [data]:
            if not isinstance(raw, dict) or not isinstance(raw.get("html_url"), str):
                continue
            url, _, fragment = raw["html_url"].partition("#")
            issue = pending.get(url)
            if not issue or type(raw.get("id")) is not int:
                continue
            if not fragment:
                if (
                    raw["id"] == issue["id"]
                    and raw.get("updated_at") == issue["updated"]
                    and raw.get("comments") == issue["comments"]
                    and identity(raw)
                    and issue.get("_author") in (None, identity(raw))
                ):
                    issue["_author"] = identity(raw)
                    issue["_association"] = raw.get("author_association")
            elif fragment == f"issuecomment-{raw['id']}":
                updated = timestamp(raw.get("updated_at"))
                if updated and updated <= timestamp(issue["updated"]):
                    old = comments[url].get(raw["id"])
                    if not old or updated > timestamp(old["updated_at"]):
                        comments[url][raw["id"]] = raw
    for url, issue in pending.items():
        rows = comments[url].values()
        if len(rows) == issue["comments"]:
            observe(issue, rows, at)
