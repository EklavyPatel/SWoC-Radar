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


def renewal(item, at):
    """Return (hours until expiry, PR-only) or None outside the renewal window."""
    discussion = settings["evidenceHours"] - elapsed(item.get("verified"), at) * 24
    state = settings["issueHours"] - elapsed(item.get("_stateAt"), at) * 24
    if not item["complete"] or min(discussion, state) <= 0:
        return 0, False
    refs = [e for e in item.get("evidence", []) if e["kind"] in PR]
    if item.get("prChecked") and not refs:
        return 0, False
    pull_left = float("inf")
    if refs:
        oldest = max(elapsed(e.get("at"), at) for e in refs)
        oldest = max(oldest, elapsed(item.get("prChecked"), at))
        pull_left = settings["prHours"] - oldest * 24

    # Spread synchronized batches over several hourly runs. A full check
    # includes PRs, so combine the work when both kinds are nearly due.
    offset = item["id"] % 5
    full = discussion <= 8 + offset or state <= 4 + offset
    if full or pull_left <= 4 + item["id"] % 3:
        return min(discussion, state, pull_left), not full
    return None


def renew(client, item, full, at):
    signals = []
    for e in item["evidence"]:
        if e["kind"] in PR:
            signals.append(pull(client, {"html_url": e["url"]}, full, item["number"], at))
        elif e["kind"] in {"work", "interest", "expired", "old", "hold", "release", "unassigned"}:
            signals.append((e["kind"], e["url"], e["at"]))
    item["prChecked"] = at
    status(item, True, signals, at)
