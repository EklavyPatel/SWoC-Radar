"""Bounded aging and selective refresh using public evidence only."""

from collections import deque

from .analysis import pull, status
from .storage import age, settings

PR = {"linked", "closed", "mention", "merged"}


def elapsed(t, at):
    try:
        days = age(t, at)
        return days if days >= 0 else 1e9
    except (TypeError, ValueError, OverflowError):
        return 1e9


def schedule(items, at, offset=0):
    def priority(i):
        return (
            elapsed(i.get("lastFailure"), at) < 0.5,
            not i.get("priority"),
            bool(i["assignees"] or i["blocked"]),
            not i["program"],
            i["difficulty"] != "Beginner",
            not i["unassigned"],
            min(elapsed(i["updated"], at), elapsed(i["created"], at)),
            i["id"],
        )

    normal = deque(sorted(items, key=priority))
    aged = deque(
        sorted(
            items,
            key=lambda i: (
                elapsed(i.get("lastFailure"), at) < 0.5,
                -elapsed(i.get("_pending"), at),
                i["id"],
            ),
        )
    )
    used = set()
    for n in range(len(items)):
        queue = aged if (n + offset) % settings["fairEvery"] == 0 else normal
        while queue[0]["id"] in used:
            queue.popleft()
        item = queue.popleft()
        used.add(item["id"])
        yield item


def pr_due(item, at):
    return any(
        e["kind"] in PR and elapsed(e.get("at"), at) * 24 >= settings["prHours"]
        for e in item.get("evidence", [])
    )


def renew(client, item, full, at):
    signals = []
    for e in item["evidence"]:
        if e["kind"] in PR:
            signals.append(pull(client, {"html_url": e["url"]}, full, item["number"], at))
        elif e["kind"] in {"work", "interest", "expired", "old", "hold", "release", "unassigned"}:
            signals.append((e["kind"], e["url"], e["at"]))
    item["prChecked"] = at
    status(item, True, signals, at)
