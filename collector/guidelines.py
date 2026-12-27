"""Conservative project-level evidence. No writes to third-party repositories."""

import base64
import re
import time
from collections.abc import Callable, Iterable
from datetime import datetime, timedelta
from urllib.parse import quote, unquote

from .github_client import Client, Failure
from .storage import age, read, settings

RULE = 1
REVIEWS = {entry["id"]: entry for entry in read("config/contribution_preferences.json")}
IDEAS = "IDEAS_WELCOME"
DISCUSS = "DISCUSS_FIRST"
EXISTING = "EXISTING_ISSUES_ONLY"
UNKNOWN = "UNKNOWN"
TARGET = (
    r"(?:your own |your |a |an )?(?:new |original |standalone )?"
    r"(?:ideas?|features?|tools?|improvements?|problems?|examples?|suggestions?|proposals?)\b"
)
INVITE = re.compile(
    rf"\b(?:propose|suggest|pitch|submit|share) {TARGET}|"
    rf"\bwe (?:welcome|encourage|invite|accept) {TARGET}|"
    rf"\b{TARGET} (?:are |is )?(?:very )?(?:welcome|encouraged|invited|accepted)\b|"
    r"\b(?:open|create|file) (?:an? |a new )?(?:issue|discussion) (?:with|for|to propose) "
    r"(?:your |an? |a new )?(?:idea|proposal|feature|tool)\b|"
    r"\bpropose your own issue\b|"
    r"\bopen a new tool idea issue\b"
)
DISCUSSION = re.compile(
    r"\b(?:discuss|talk to|seek approval|ask for approval|get approval|contact (?:us|the maintainers?)|"
    r"start a discussion|open a discussion|obtain approval)\b.{0,90}\b(?:first|before|prior to)\b|"
    r"\b(?:before|first)\b.{0,70}\b(?:discuss|ask|approval|discussion|contact)\b|"
    r"\b(?:prior approval|discussion) (?:is )?required\b"
)
RESTRICT = re.compile(
    r"\b(?:only (?:work on|pick|choose|use|accept|take)|work (?:only on|on only)) "
    r"(?:an? |the )?(?:existing |assigned |listed )+issues?\b|"
    r"\b(?:existing|assigned) issues only\b|"
    r"\b(?:work|contribute) only on issues (?:that are )?assigned to you\b|"
    r"\b(?:do not|don't|never) (?:create|file|open|submit) (?:any )?(?:new |your own )issues?\b"
)
NEGATIVE = re.compile(
    r"\b(?:no|not|never|don't|cannot|can't|won't|avoid|refrain|closed|paused|suspended|"
    r"disabled|unwanted|unsolicited|aren't|isn't|shouldn't|stop|without|reject|disallow)\b"
)
VETO = re.compile(
    r"\b(?:do not|don't|never|cannot|can't|no longer|avoid|not currently|not) "
    r"(?:accept\w*|welcom\w*|allow\w*|propose|suggest|submit|open|create|send|file|encourage)"
    r".{0,45}\b(?:ideas?|features?|proposals?|suggestions?|improvements?|pull requests?|new issues?)\b|"
    r"\b(?:ideas?|proposals?|feature requests?|suggestions?) (?:are |is |currently )*"
    r"(?:closed|suspended|paused|disabled|not welcome|not accepted|aren't welcome|no longer accepted)\b|"
    r"\b(?:not accepting|no longer accepting) (?:new )?(?:ideas|proposals|feature requests)\b|"
    r"\b(?:no (?:new )?(?:ideas|proposals|feature requests)|unsolicited pull requests?)\b"
)
UNRELATED = re.compile(
    r"\b(?:chatbot|model|bot|assistant|script|prompt|report a bug|"
    r"existing|listed|list of|below|backlog|assigned|already|board)\b"
)
PATH = re.compile(
    r"(?:(?:docs/|\.github/)?(?:readme|contributing|contribution[-_]guidelines|discussions?)"
    r"(?:\.(?:md|markdown|rst|txt))?|(?:\.github/|docs/)?issue_template"
    r"(?:\.md|/(?:config|[^/]*(?:feature|idea|proposal|suggest|enhance)[^/]*)\.(?:ya?ml|md)))",
    re.I,
)


def lines(text: str) -> Iterable[str]:
    fence = ""
    example = False
    text = re.sub(r"<(pre|code|blockquote)\b[^>]*>.*?(?:</\1>|$)", "", text, flags=re.S | re.I)
    for raw in re.sub(r"<!--.*?(?:-->|$)", "", text, flags=re.S).splitlines():
        line = raw.strip()
        if line.startswith(("```", "~~~")):
            if not fence or line.startswith(fence):
                fence = "" if fence else line[:3]
            continue
        if line.startswith("#") and not fence:
            example = bool(re.search(r"\b(?:examples?|samples?|ideas board|roadmap)\b", line, re.I))
        if fence or example or raw.startswith(("    ", "\t")) or line.startswith((">", '"', "“")):
            continue
        line = re.sub(r'“[^”]*”|"[^"]*"', "", line[:1000])
        line = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", line[:1000])
        line = re.sub(r"`[^`]*`|https?://\S+|<[^>]+>|[*_]", "", line).strip()
        if line and not re.search(r"\b(?:example|e\.g\.|sample|for instance)\b", line, re.I):
            for sentence in re.split(r"(?<=[a-z][.!?])\s+", line, flags=re.I):
                yield sentence[:240]


def signal(sentence: str, template: bool) -> str | None:
    """Use restrictions as evidence even when invitations are too weak to count."""
    s = sentence.lower().replace("’", "'")
    if re.search(r"\b(?:not required|no need|not discuss|do not need|never discuss)\b", s):
        return None
    restricted = RESTRICT.search(s)
    invited = INVITE.search(s)
    if restricted and invited:
        return UNKNOWN
    if DISCUSSION.search(s):
        return DISCUSS
    if restricted:
        return EXISTING
    if VETO.search(s):
        return UNKNOWN
    if not template and invited and not NEGATIVE.search(s) and not UNRELATED.search(s):
        return IDEAS
    return None


def signals(path: str, text: str) -> Iterable[tuple[str, str]]:
    template = "issue_template" in path.lower()
    for line in lines(text):
        if mode := signal(line, template):
            yield mode, line


def classify(project: dict, docs: dict, at: str) -> dict:
    """Keep one short source per distinct signal, preferring the contribution guide."""
    hits = {}
    base = project["url"] + "/blob/" + quote(project["branch"], safe="") + "/"
    review = REVIEWS.get(project["id"])
    reviewed = None
    for path in sorted(docs, key=lambda x: ("contribut" not in x.lower(), x)):
        for mode, excerpt in docs[path]:
            hits.setdefault(mode, dict(source=path, url=base + quote(path), excerpt=excerpt))
            if (
                review
                and review["full"].lower() == project["full"].lower()
                and review["checked"] <= at < review["expires"]
                and review["mode"] == mode
                and path == review["source"]
                and review["excerpt"] in excerpt
                and review["url"].split("#")[0] == base + quote(path)
            ):
                reviewed = review
    mode = next(iter(hits)) if len(hits) == 1 else UNKNOWN
    if reviewed and mode != UNKNOWN:
        target = reviewed.get("destination", "")
        template = target.partition("template=")[2]
        has_config = any(path.lower().endswith(("/config.yml", "/config.yaml")) for path in docs)
        if template:
            if ".github/ISSUE_TEMPLATE/" + template in docs:
                return dict(reviewed)
        elif not (has_config and target.endswith("/issues/new")):
            return dict(reviewed)
    result = dict(
        mode=mode,
        confidence="explicit" if mode != UNKNOWN else "unverified",
        checked=at,
        expires=(datetime.fromisoformat(at) + timedelta(days=settings["guidelineExpiryDays"]))
        .isoformat()
        .replace("+00:00", "Z"),
        rule=RULE,
        full=project["full"],
        id=project["id"],
    )
    if hits:
        result.update(next(iter(hits.values())))
        if len(hits) > 1:
            result["conflict"] = list(hits.values())[1]
    else:
        result.update(source="Repository", url=project["url"], excerpt="")
    return result


def plan_files(p: dict, job: dict, at: str, tree: dict) -> None:
    """Keep signals for unchanged blobs, including cached negative checks."""
    if not isinstance(tree.get("tree"), list) or tree.get("truncated"):
        raise Failure("incomplete tree")
    prefix = p["url"] + "/blob/" + p["branch"] + "/"
    guide = unquote(p.get("guide", "")).removeprefix(prefix)
    files = {
        f["path"]: f["sha"]
        for f in tree["tree"]
        if f["type"] == "blob"
        and f.get("mode") != "120000"
        and len(f["path"]) <= 180
        and (PATH.fullmatch(f["path"]) or f["path"] == guide)
        and re.fullmatch(r"[a-f0-9]{40}", f["sha"])
    }
    if len(files) > 24:
        raise Failure("too many guideline files")
    prior = job.get("files", {})
    docs = {k: v for k, v in prior.items() if files.get(k) == v["sha"]}
    job.update(started=at, todo=files, files=docs)


def read_signals(path: str, blob: dict) -> list[tuple[str, str]]:
    if blob["encoding"] != "base64" or blob.get("size", 0) > 512000:
        raise Failure("unsupported guideline file")
    body = base64.b64decode("".join(blob["content"].split()), validate=True).decode("utf-8")
    found = {}
    for mode, excerpt in signals(path, body):
        found.setdefault(mode, excerpt)
    return list(found.items())


def refresh_project(p: dict, job: dict, at: str, get: Callable[[str], dict]) -> None:
    api = "/repos/" + p["full"]
    if "todo" not in job or age(job.get("started"), at) >= 1:
        tree = get(api + "/git/trees/" + quote(p["branch"], safe="") + "?recursive=1")
        plan_files(p, job, at, tree)
    for path, sha in job["todo"].items():
        if path not in job["files"]:
            blob = get(api + "/git/blobs/" + sha)
            job["files"][path] = dict(sha=sha, signals=read_signals(path, blob))
    # Publish only after every selected file has been checked.
    docs = {k: v["signals"] for k, v in job["files"].items()}
    p["contribution"] = classify(p, docs, at)
    job.pop("todo")
    job["finished"] = at


def enrich_guidelines(client: Client, projects: list[dict], state: dict, at: str) -> None:
    """Checkpoint a bounded tree/blob walk. Only sanitized signals survive between jobs."""
    cache = state.setdefault("guidelines", {})
    limit = min(client.budget, client.count + settings["guidelineRequests"])

    def exhausted() -> bool:
        return (
            client.count >= limit
            or time.monotonic() >= client.deadline
            or (client.remaining is not None and client.remaining <= settings["reserve"])
        )

    def get(path: str) -> dict:
        if exhausted():
            raise Failure("budget")
        # The client counts retries and redirects against its budget too.
        budget = client.budget
        client.budget = limit
        try:
            return client.get(path)[0]
        finally:
            if client.budget == limit:
                client.budget = budget

    active = [p for p in projects if p["active"] and p.get("branch")]

    def rotation(p: dict) -> tuple[bool, str]:
        job = cache.get(str(p["id"]), {})
        return (not job.get("resume"), job.get("attempt", ""))

    for p in sorted(active, key=rotation):
        key = str(p["id"])
        job = cache.setdefault(key, {})
        identity = dict(full=p["full"], branch=p["branch"], rule=RULE)
        if any(job.get(k) != v for k, v in identity.items()):
            if job and job.get("full") != p["full"]:
                p.pop("contribution", None)
            job.clear()
            job.update(identity)
        if age(job.get("finished"), at) < settings["guidelineRefreshDays"]:
            continue
        if exhausted():
            break
        job["attempt"] = at
        job.pop("resume", None)
        try:
            refresh_project(p, job, at, get)
        except (Failure, KeyError, ValueError, TypeError, AttributeError) as exc:
            if str(exc) == "budget":
                job["resume"] = True
                break
            if client.count >= min(limit, client.budget):
                break
