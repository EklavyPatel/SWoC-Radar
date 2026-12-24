import re
from .storage import read, settings, age
from .github_client import Failure

labels = read("config/label_mappings.json")
dictionary = read("config/skill_mappings.json")


def norm(text):
    return re.sub(r"[\W_]+", " ", text.lower()).strip()


def classify(raw, repo, text):
    names = {}
    for label in raw:
        key = re.sub(r"^(?:difficulty|level) (?=[a-z])", "", norm(label))
        names[re.sub(r"^level([123])$", r"level \1", key)] = label
    levels = ["Beginner", "Intermediate", "Advanced"]
    override = labels["overrides"].get(repo, {})
    hits = {override[x] for x in names if x in override}
    supporting = [names[x] for x in names if x in override]
    if not hits:
        for level in levels:
            for x in names.keys() & set(labels[level]):
                hits.add(level)
                supporting.append(names[x])
    if hits:
        return (
            next(iter(hits)) if len(hits) == 1 else "Conflicting",
            "Labels · " + ", ".join(sorted(supporting)),
        )
    if re.search(r"(?im)^\s*(?:difficulty|level)\s*[:-]\s*(beginner|easy|good first issue)\s*$", text):
        return "Beginner", "Inferred from stated difficulty"
    return "Unknown", "No reliable difficulty label"


patterns = {
    skill: re.compile(
        r"(?<![\w+#.])(?:" + "|".join(map(re.escape, [skill, *aliases])) + r")(?![\w+#])", re.I
    )
    for skill, aliases in dictionary.items()
}


def skills(text):
    return [
        s
        for s, p in patterns.items()
        if p.search(text) and (s != "Go" or re.search(r"\bGo\b|(?i:\bgolang\b)", text))
    ]


def clean(body):
    text = re.sub(r"(?ms)^\s*(```|~~~).*?(?:^\s*\1|\Z)|<!--.*?-->", "", body or "")
    text = re.sub(r"`[^`]*`", "", text)
    return "\n".join(
        line
        for line in text.splitlines()
        if not re.match(r"(?i)^\s*(?:>|example|e\.g\.|sample|for example)", line)
    )


withdraw = r"no longer working|unassign me|someone else can take|cannot continue|can.t continue|dropping this|withdraw|not working on this anymore"
interest = r"(?m)^/assign(?:\s+me)?[.!]?$|\bi(?: would|'d) (?:love|be happy) to (?:work|take|contribute|pick|help|fix)|\bi(?: am|'m) interested in (?:this|the issue)|(?:could|can|would) you (?:please )?assign (?:it|this issue) to me|(?:can|may|could) i (?:work|take|contribute|be assigned)|assign (?:this (?:issue )?to )?me|i(?: would|.d) like to (?:contribute|work|take)|interested in (?:working|taking|contributing)|i want to work"
work = r"\bi(?: have|'ve) (?:already )?(?:started|implemented|opened a pr|submitted a pr)|\bi(?: am|'m) (?:currently )?implementing|i(?: am|.m) (?:currently )?working|i (?:have )?started (?:implementing|working)|i(?: will|.ll) submit a (?:pr|pull request)|i (?:have )?(?:already )?fixed this locally|^working on (?:a solution|this)|^opening a pr"
stop = r"(?:this|issue) is (?:currently )?(?:blocked|reserved)|please wait before starting|no longer accepting contributions"
release = r"issue is open again|anyone can work on this"


def comments(rows, at, since=None):
    claims, historical = {}, {}
    instruction = None
    activity = since
    for c in sorted(rows, key=lambda x: x.get("updated_at") or x["created_at"]):
        user = c.get("user") or {}
        login = user.get("login", "")
        t = c.get("updated_at") or c["created_at"]
        if (
            not login
            or c.get("performed_via_github_app")
            or user.get("type") == "Bot"
            or login.endswith("[bot]")
            or (since and t <= since)
        ):
            continue
        activity = t
        body = clean(c["body"]).lower().replace("’", "'").strip()
        link = c["html_url"]
        # Keep negation and question context local. A technical caveat in a
        # later sentence must not cancel an earlier commitment.
        for sentence in re.split(r"(?<=[.?!])\s+|\n+", body):
            sentence = sentence.strip()
            if re.search(withdraw, sentence) and not re.search(r"\b(?:do not|don.t) unassign", sentence):
                claims.pop(login, None)
                historical.pop(login, None)
                continue
            if re.search(r"\b(not|never|don.t|can.t|cannot|won.t|isn.t|no one)\b", sentence):
                continue
            if c.get("author_association") in ("OWNER", "MEMBER", "COLLABORATOR"):
                if re.search(stop, sentence):
                    instruction = ("hold", link, t)
                    continue
                if re.search(release, sentence):
                    claims.clear()
                    instruction = ("release", link, t)
                    continue
            kind = (
                "work"
                if re.search(work, sentence, re.M) and "?" not in sentence
                else "interest"
                if re.search(interest, sentence)
                else None
            )
            if kind:
                if age(t, at) <= settings[kind + "Days"]:
                    if login not in claims or kind == "work":
                        claims[login] = (kind, link, t)
                else:
                    historical[login] = (
                        "old" if age(t, at) > settings["oldDays"] else "expired",
                        link,
                        t,
                    )
    return list(claims.values()), list(historical.values())[-3:], instruction, activity


def pull(client, ref, full, number, at):
    match = re.fullmatch(r"https://github.com/([\w.-]+/[\w.-]+)/pull/(\d+)", ref["html_url"])
    if not match:
        raise Failure("invalid PR")
    repo, n = match.groups()
    data, _ = client.get(f"/repos/{repo}/pulls/{n}")
    if data["base"]["repo"]["private"]:
        raise Failure("non-public PR")
    body = clean(data.get("body"))
    target = rf"(?:{re.escape(full)}#|https://github.com/{re.escape(full)}/issues/){number}\b"
    if repo.lower() == full.lower():
        target = rf"(?:{target}|#{number}\b)"
    linked = re.search(
        rf"(?im)^\s*(?:[-*] )?(?:fix(?:es|ed)?|clos(?:e|es|ed)|resolv(?:e|es|ed))\s*:?[ \t]+{target}",
        body,
    )
    if data["state"] == "closed":
        kind = "merged" if data["merged"] else "closed"
    elif data["state"] == "open":
        kind = "linked" if linked else "mention"
    else:
        raise Failure("invalid PR state")
    return kind, data["html_url"], at, bool(data.get("draft"))


messages = dict(
    hold="Maintainer requested a pause",
    release="Maintainer reopened availability",
    work="Recent work claim",
    work_label="A project label indicates assigned or ongoing work",
    interest="Recent contributor interest",
    old="Historical claim over 30 days old",
    expired="Past claim outside freshness window",
    linked="Open PR with a closing reference",
    mention="Open PR reference, resolution unclear",
    merged="Merged PR references this open issue. Review manually",
    closed="Closed unmerged PR",
    assigned="Current GitHub assignees",
    blocked="Locked, excluded or blocked by label",
    clear="No active claim or open PR detected",
    missing="Evidence incomplete or expired",
    unassigned="Assignment removed",
)


def status(issue, complete, signals, at):
    flags = {s[0] for s in signals}
    work_label = next((x for x in issue.get("labels", []) if norm(x) in labels["work"]), None)
    if issue["assignees"]:
        primary = "ASSIGNED"
    elif issue["blocked"] or "hold" in flags:
        primary = "BLOCKED"
    elif "linked" in flags:
        primary = "LINKED_OPEN_PR"
    elif not complete or "merged" in flags:
        primary = "UNKNOWN"
    elif work_label or flags & {"mention", "work"}:
        primary = "POSSIBLY_IN_PROGRESS"
    elif "interest" in flags:
        primary = "INTEREST_SHOWN"
    else:
        primary = "LIKELY_AVAILABLE"
    signals = list(signals)
    for key, yes in [
        ("assigned", issue["assignees"]),
        ("work_label", work_label),
        ("blocked", issue["blocked"]),
        ("missing", not complete),
        ("clear", primary == "LIKELY_AVAILABLE"),
    ]:
        if yes:
            signals.append((key, issue["url"], at))
    issue.update(
        status=primary,
        complete=complete,
        confidence="Low"
        if primary == "UNKNOWN"
        else "High"
        if primary in ("ASSIGNED", "BLOCKED", "LINKED_OPEN_PR")
        else "Moderate",
        evidence=[
            dict(kind=k, url=u, at=t, text=messages[k] + (" (draft)" if d and d[0] else ""))
            for k, u, t, *d in signals
        ],
    )


def enrich(client, issue, full, at):
    path = f"/repos/{full}/issues/{issue['number']}"
    events = client.pages(path + "/timeline")
    since = max((e["created_at"] for e in events if e["event"] == "reopened"), default=None)
    removed = max((e["created_at"] for e in events if e["event"] == "unassigned"), default=None)
    # Public timeline comments contain the same fields. Only reuse a
    # complete set of unique records. Fall back on any discrepancy.
    rows = [e for e in events if e["event"] == "commented"]
    fields = {"id", "body", "created_at", "updated_at", "html_url", "user", "author_association"}
    if (
        len(rows) != issue["comments"]
        or any(not fields.issubset(r) for r in rows)
        or len({r["id"] for r in rows}) != len(rows)
    ):
        rows = client.pages(path + "/comments")
        if len(rows) != issue["comments"]:
            raise Failure("comment count changed")
    if len({r["id"] for r in rows}) != issue["comments"]:
        raise Failure("incomplete comments")
    claims, history, instruction, activity = comments(rows, at, since)
    signals = claims + history + ([instruction] if instruction else [])
    if removed and not issue["assignees"]:
        signals.append(("unassigned", issue["url"], removed))
    refs = {}
    seen_people = set()
    for event in reversed(events):
        if event["event"] in ("assigned", "unassigned"):
            login = (event.get("assignee") or {}).get("login")
            if login and login not in seen_people:
                seen_people.add(login)
                if (login in issue["assignees"]) != (event["event"] == "assigned"):
                    raise Failure("assignment changed")
    for event in events:
        if event["event"] == "cross-referenced":
            ref = event["source"]["issue"]
            if "pull_request" in ref:
                refs[ref["html_url"]] = ref
    for ref in refs.values():
        signals.append(pull(client, ref, full, issue["number"], at))
    issue.update(
        verified=at,
        competition=len(claims),
        activity=activity or issue["created"],
        unassigned=(removed or issue.get("unassigned")) if not issue["assignees"] else None,
    )
    status(issue, True, signals, at)
