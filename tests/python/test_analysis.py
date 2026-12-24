import pytest
from collector.analysis import classify, skills, comments, enrich, status, labels
from collector.github_client import Failure

AT = "2026-12-24T00:00:00Z"
OLD = "2026-10-01T00:00:00Z"
URL = "https://github.com/example/project/issues/12"


def comment(body, user="dev", t=AT, role="NONE"):
    return dict(
        body=body,
        created_at=t,
        html_url=URL,
        user=dict(login=user, type="User"),
        author_association=role,
    )


@pytest.mark.parametrize(
    "message,kind",
    [
        ("Can I work on this?", "interest"),
        ("Please assign this to me", "interest"),
        ("May I take this issue?", "interest"),
        ("Interested in working on this", "interest"),
        ("I would like to contribute", "interest"),
        ("I am working on this", "work"),
        ("I have started implementing this", "work"),
        ("I will submit a PR soon", "work"),
        ("Working on a solution", "work"),
        ("I have already fixed this locally", "work"),
        ("Opening a PR shortly", "work"),
        ("> I am working on this", None),
        ("~~~\nI am working on this\n~~~", None),
        ("`I am working on this`", None),
        ("I am not working on this", None),
        ("Example: Can I work on this?", None),
        ("Estoy trabajando en esto", None),
        ("Can someone check this?", None),
    ],
)
def test_language(message, kind):
    claims = comments([comment(message)], AT)[0]
    assert ([c[0] for c in claims] or [None]) == [kind]


@pytest.mark.parametrize(
    "message",
    [
        "I am no longer working on this",
        "Please unassign me",
        "Someone else can take this",
        "I cannot continue working on this",
        "I am dropping this issue",
    ],
)
def test_withdraw(message):
    claims = comments(
        [comment("I am working on this"), comment("Please assign me", "next"), comment(message)], AT
    )[0]
    assert len(claims) == 1 and claims[0][0] == "interest"


def test_history():
    assert not comments([comment("Please assign me", "helper[bot]")], AT)[0]
    assert not comments([comment("Please assign me", t=OLD)], AT)[0]
    assert not comments([comment("I am working on this", t=OLD)], AT, AT)[0]
    assert not comments(
        [comment("Please assign me"), comment("Anyone can work on this", role="OWNER")], AT
    )[0]
    assert comments([comment("This issue is reserved")], AT)[2] is None
    assert comments([comment("Please wait before starting", role="MEMBER")], AT)[2][0] == "hold"
    assert not comments([dict(comment("Please unassign me", t=OLD), updated_at=AT)], AT)[0]


@pytest.mark.parametrize(
    "raw,want",
    [
        ("Good first issue", "Beginner"),
        ("good-first-issue", "Beginner"),
        ("beginner_friendly", "Beginner"),
        ("LEVEL: 1", "Beginner"),
        ("help wanted", "Unknown"),
        ("advanced only", "Advanced"),
        ("not beginner friendly", "Unknown"),
        ("not easy", "Unknown"),
        ("", "Unknown"),
        ("easy,hard", "Conflicting"),
        ("SWoC", "Unknown"),
    ],
)
def test_levels(raw, want):
    assert classify(raw.split(","), "repo", "")[0] == want


def test_override(monkeypatch):
    monkeypatch.setitem(labels["overrides"], "repo", {"small": "Beginner"})
    assert classify(["small", "hard"], "repo", "")[0] == "Beginner"


@pytest.mark.parametrize(
    "raw,want",
    [
        ("JavaScript", ["JavaScript"]),
        ("C++", ["C++"]),
        ("C#", ["C#"]),
        ("ReactJS", ["React"]),
        ("Node", ["Node.js"]),
        ("Node.js", ["Node.js"]),
        ("pandas", ["pandas"]),
        ("Python", ["Python"]),
        ("PostgreSQL", ["PostgreSQL"]),
        ("", ""),
        ("C", ["C"]),
    ],
)
def test_skills(raw, want):
    assert skills(raw) == (want or [])


def issue():
    return dict(assignees=[], blocked=False, number=12, url=URL, created=OLD, comments=0)


@pytest.mark.parametrize(
    "complete,people,blocked,want",
    [
        (True, [], False, "LIKELY_AVAILABLE"),
        (False, [], False, "UNKNOWN"),
        (False, ["one"], False, "ASSIGNED"),
        (True, ["a", "b"], False, "ASSIGNED"),
        (True, [], True, "BLOCKED"),
    ],
)
def test_priority(complete, people, blocked, want):
    i = dict(issue(), assignees=people, blocked=blocked)
    status(i, complete, [], AT)
    assert i["status"] == want


class Client:
    events = []

    def pages(self, url):
        return self.events if url.endswith("timeline") else []

    def get(self, url):
        return self.pr, None


@pytest.mark.parametrize(
    "repo,body,state,merged,draft,want",
    [
        ("example/project", "Fixes #12", "open", False, False, "LINKED_OPEN_PR"),
        ("example/project", "Fixes #123", "open", False, False, "POSSIBLY_IN_PROGRESS"),
        ("example/project", "Mention #12", "open", False, False, "POSSIBLY_IN_PROGRESS"),
        ("example/project", "Fixes #12", "closed", False, False, "LIKELY_AVAILABLE"),
        ("example/project", "Fixes #12", "closed", True, False, "UNKNOWN"),
        ("other/proj", "Fixes #12", "open", False, False, "POSSIBLY_IN_PROGRESS"),
        ("other/proj", "Resolves example/project#12", "open", False, True, "LINKED_OPEN_PR"),
    ],
)
def test_pr(repo, body, state, merged, draft, want):
    i = issue()
    c = Client()
    url = f"https://github.com/{repo}/pull/2"
    c.pr = dict(
        body=body,
        base={"repo": {"private": False}},
        merged=merged,
        draft=draft,
        state=state,
        html_url=url,
    )
    c.events = [dict(event="cross-referenced", source=dict(issue=dict(html_url=url, pull_request={})))]
    enrich(c, i, "example/project", AT)
    assert i["status"] == want
    assert ("draft" in i["evidence"][0]["text"]) == draft


def test_incomplete():
    i = dict(issue(), comments=2)
    status(i, False, [], AT)
    with pytest.raises(Failure):
        enrich(Client(), i, "example/project", AT)
    assert i["status"] == "UNKNOWN"


def test_conflicting_signal_and_withdrawal():
    i = dict(issue(), assignees=["owner"])
    status(i, True, [("release", URL, AT), ("work", URL, AT)], AT)
    assert i["status"] == "ASSIGNED" and len(i["evidence"]) == 3
    assert len(comments([comment("Please assign me")] * 3, AT)[0]) == 1
    assert not comments([comment("I am working on this"), comment("Please unassign me")], AT)[0]
    assert i["assignees"] == ["owner"]


def test_bot_and_markdown_fence():
    bot = comment("I am working on this")
    bot["user"]["type"] = "Bot"
    assert not comments([bot, comment("```python\nI am working on this\n```")], AT)[0]


@pytest.mark.parametrize(
    "body",
    [
        "I'd love to work on this issue.",
        "I’d be happy to pick this up.",
        "/assign",
        "I’m interested in this task",
        "Could you please assign it to me?",
    ],
)
def test_interest_variations(body):
    assert comments([comment(body)], AT)[0][0][0] == "interest"


def test_current_project_levels():
    assert classify(["level:intermediate"], "imDarshanGK/AI-dev-assistant", "")[0] == "Intermediate"
    assert (
        classify(["difficulty: medium", "level3"], "DivyashreeR008/Open-Agents", "")[0] == "Intermediate"
    )
    assert classify(["difficulty: medium", "level3"], "other/repo", "")[0] == "Conflicting"
    assert classify(["level: medium"], "devlup-labs/CogniOS", "")[0] == "Intermediate"
    assert classify(["LEVEL2"], "other/repo", "")[0] == "Intermediate"


def test_timeline_comments_and_assignment_label():
    c = Client()
    c.events = [dict(comment("I'd love to work on this"), event="commented", id=32, updated_at=AT)]
    i = dict(issue(), comments=1)
    enrich(c, i, "example/project", AT)
    assert i["status"] == "INTEREST_SHOWN"
    i["labels"] = ["assigned"]
    status(i, True, [], AT)
    assert i["status"] == "POSSIBLY_IN_PROGRESS"
    assert not i["assignees"]


def test_interest_is_not_canceled_by_a_technical_caveat():
    text = "Hello! I'd love to work on this issue.\nThe exported format does not include every field."
    assert comments([comment(text)], AT)[0][0][0] == "interest"
    assert comments([comment("Can I ask a question? I am working on this.")], AT)[0][0][0] == "work"
    assert not comments([comment("/assign @someone")], AT)[0]
    assert not comments([comment("I am working on this. Please unassign me.")], AT)[0]
