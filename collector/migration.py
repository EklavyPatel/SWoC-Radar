"""Recover matching raw content, never reconstruct damaged excerpts."""

from pathlib import Path
from .storage import read
from .content import VERSION, fields
from .technology import evidence


def pending(item):
    return item.get("descriptionVersion") != VERSION or not isinstance(item.get("preview"), str)


def recover(items, folder=Path("state/cache")):
    needed = {i["id"]: i for i in items if pending(i)}
    count = 0
    for path in folder.glob("*"):
        if not needed:
            break
        if not path.is_file() or path.is_symlink():
            continue
        try:
            data = read(path)["data"]
        except (ValueError, KeyError, TypeError, OSError):
            continue
        for raw in data if isinstance(data, list) else [data]:
            if not isinstance(raw, dict) or type(raw.get("id")) is not int:
                continue
            item = needed.get(raw["id"])
            if (
                not item
                or "pull_request" in raw
                or "body" not in raw
                or not isinstance(raw["body"], (str, type(None)))
            ):
                continue
            if (
                raw.get("html_url") != item["url"]
                or raw.get("updated_at") != item["updated"]
                or raw.get("title") != item["title"]
            ):
                continue
            item.update(fields(raw))
            sources = evidence(raw["title"], raw["body"], item.get("labels", []))
            item.update(skillSources=sources, skills=list(sources))
            del needed[item["id"]]
            count += 1
    return count


def targets(previous, extra_pages):
    # Use ordinary paginated reconciliation instead of a separate per-issue pass.
    scores = {}
    for repo, items in previous.items():
        missing = [i for i in items.values() if pending(i)]
        if missing:
            scores[repo] = sum(
                1
                + 3 * (i.get("status") == "LIKELY_AVAILABLE")
                + 2 * (i.get("difficulty") == "Beginner")
                + bool(i.get("program"))
                for i in missing
            ) / max(1, (len(items) + 99) // 100)
    # The first list page replaces the normal incremental request. Reserve
    # extra pages for larger projects in opportunity order.
    selected = set()
    for repo in sorted(scores, key=lambda k: (-scores[k], k)):
        extra = (len(previous[repo]) - 1) // 100
        if extra <= extra_pages:
            extra_pages -= extra
            selected.add(repo)
    return selected
