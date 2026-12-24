"""Public association observations. No logins or comment bodies in summaries."""

import re
from collections import defaultdict
from datetime import datetime, timedelta
from statistics import median
from pydantic import BaseModel, Field
from .storage import settings, read, age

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


def observe(issue, rows, at):
    for field in ("_reply", "_latest", "teamReply"):
        issue.pop(field, None)
    author = issue.get("_author")
    if not author:
        return
    dates = []
    for c in rows:
        user = c.get("user") or {}
        body = (c.get("body") or "").strip()
        if (
            not body
            or user.get("type") == "Bot"
            or user.get("login", "").endswith("[bot]")
            or c.get("performed_via_github_app")
            or user.get("id") == author
            or re.match(
                r"(?i)^(?:welcome\b|thanks? (?:you )?for (?:opening|raising|creating)|thank you for (?:opening|raising)|automated|this is an automated)",
                body,
            )
        ):
            continue
        if not user.get("id") or not c.get("author_association"):
            return
        if c["author_association"] not in team:
            continue
        try:
            if age(c["created_at"], at) < 0 or age(issue["created"], c["created_at"]) < 0:
                return
        except (ValueError, TypeError, KeyError):
            return
        dates.append(c["created_at"])
    issue["teamReply"] = bool(dates)
    if dates:
        issue.update(_reply=min(dates), _latest=max(dates))


def aggregate(projects, issues, at):
    recent = defaultdict(list)
    for i in issues:
        if 2 <= age(i["created"], at) <= settings["responseDays"]:
            recent[i["repo"]].append(i)
    for p in projects:
        pool = sorted(recent[p["id"]], key=lambda i: (i["created"], i["id"]), reverse=True)[
            : settings["responseLimit"]
        ]
        sample = [
            i
            for i in pool
            if i["complete"]
            and not i["stale"]
            and "teamReply" in i
            and (not i["teamReply"] or i.get("_reply"))
        ]
        replied = [i for i in sample if i["teamReply"]]
        minimum = max(10, settings["responseMinimum"])
        result = Summary(
            observedAt=at,
            incomplete=sum(not i["complete"] or i["stale"] for i in pool),
            missingAuthor=sum(not i.get("_author") for i in pool),
            eligible=len(pool),
            sampled=len(sample),
            responded=len(replied),
            minimum=minimum,
            start=(datetime.fromisoformat(at) - timedelta(days=settings["responseDays"]))
            .date()
            .isoformat(),
            end=(datetime.fromisoformat(at) - timedelta(days=2)).date().isoformat(),
        )
        if len(sample) >= minimum:
            result.rate = round(len(replied) / len(sample), 4)
            if replied:
                result.medianHours = round(
                    median(age(i["created"], i["_reply"]) * 24 for i in replied), 1
                )
                result.latest = max(i["_latest"] for i in replied)
        p["response"] = result.model_dump(exclude_none=True)
