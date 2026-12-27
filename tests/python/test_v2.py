import pytest
from collector.content import excerpt, searchable


@pytest.mark.parametrize(
    "body",
    [
        "`npm test`",
        "src/api_v2.ts",
        "- [x] task",
        "```js\nx()\n```\n```\ncli\n```",
        "`broken",
        "",
        "路径",
    ],
)
def test_content(body):
    assert excerpt(body) == (body, False)
    assert "`" not in searchable(body)


def test_limits():
    assert excerpt(None) == ("", False)
    assert excerpt("a" * 900) == ("a" * 650, True)


@pytest.mark.parametrize("name", ["swoc", "SWOC7", "swoc-7", "swoc season 7", "Social Winter of Code"])
def test_program(name, monkeypatch):
    from collector.analysis import eligibility, labels

    assert eligibility([name, "not swoc"], "a/b") == ([name], True)
    assert eligibility(["winter of code", "swoc 8", "not-swoc7"], "a/b") == ([], False)
    assert eligibility([], "a/b") == ([], False)
    monkeypatch.setitem(labels, "projectPrograms", {"a/b": ["winter approved"]})
    assert eligibility(["winter-approved"], "a/b") == (["winter-approved"], False)


def test_shared_claims():
    from collector.storage import read
    from collector.analysis import comments

    at = "2026-12-24T00:00:00Z"
    for body, expected in read("tests/fixtures/parity.json"):
        signals = comments(
            [
                dict(
                    user={"login": "a"},
                    body=body,
                    created_at=at,
                    html_url="https://github.com/a/b/issues/1",
                )
            ],
            at,
        )[0]
        assert (signals[0][0] if signals else None) == expected


@pytest.mark.parametrize(
    "people,expected",
    [([], 0), (["dev"], 1), (["dev", "dev"], 1), (["dev", "other"], 2), (["bot[bot]"], 0)],
)
def test_competition(people, expected):
    from collector.analysis import comments

    at = "2026-12-24T00:00:00Z"
    rows = [
        dict(
            user={"login": p},
            body="I am working on this",
            created_at=at,
            html_url="https://github.com/a/b/issues/1",
        )
        for p in people
    ]
    stats = {}
    assert len(comments(rows, at, stats=stats)[0]) == expected
    assert not comments(rows + [dict(r, body="Please unassign me") for r in rows], at, stats=stats)[0]
    assert stats["withdrawn"] == expected


def test_aged_queue_and_dedup():
    from collector.queueing import schedule, elapsed

    at = "2026-12-24T00:00:00Z"
    old = "2026-12-01T00:00:00Z"
    items = [
        dict(
            id=n,
            updated=at,
            created=at,
            assignees=[],
            program=True,
            blocked=False,
            unassigned=None,
            difficulty="Beginner",
            _pending=at,
        )
        for n in range(12)
    ]
    items[-1].update(_pending=old, assignees=["someone"])
    ranked = list(schedule(items, at, 1))
    assert ranked[3]["id"] == 11 and len({i["id"] for i in ranked}) == 12
    assert elapsed("bad", at) > 1000


@pytest.mark.parametrize("size,answers,rate", [(9, 4, None), (10, 0, 0), (12, 8, 8 / 12)])
def test_team_stats(size, answers, rate):
    from collector.responses import aggregate, observe

    at = "2026-12-24T00:00:00Z"
    p = {"id": 1}
    items = []
    for n in range(size):
        i = dict(
            repo=1,
            id=n,
            _author=1,
            _association="NONE",
            created="2026-12-12T00:00:00Z",
            complete=True,
            stale=False,
        )
        c = dict(
            user={"id": 2},
            created_at=f"2026-12-12T{n:02}:00:00Z",
            body="Confirmed the problem.",
            author_association="MEMBER",
        )
        observe(
            i,
            [
                dict(c, user={"id": 1}),
                dict(c, user={"id": 2, "type": "Bot"}),
                dict(c, body="Welcome here"),
            ]
            + ([c] if n < answers else []),
            at,
        )
        items.append(i)
    aggregate([p], items, at)
    r = p["response"]
    assert r["responded"] == answers
    if rate is None:
        assert "rate" not in r
    else:
        assert r["rate"] == pytest.approx(rate, abs=0.0001)
    if answers == 8:
        assert r["medianHours"] == 3.5
    observe(i, [dict(c, created_at="bad")], at)
    assert "teamReply" not in i
    items[0]["complete"] = False
    aggregate([p], items, at)
    assert p["response"]["sampled"] == size - 2


def test_shared_status_order():
    from collector.analysis import status
    from collector.storage import read

    at = "2026-12-24T00:00:00Z"
    for kinds, complete, expected in read("tests/fixtures/availability.json"):
        issue = dict(
            assignees=["a"] if "assigned" in kinds else [],
            blocked=False,
            url="https://github.com/example/repo/issues/3",
        )
        status(issue, complete, [(k, issue["url"], at) for k in kinds if k != "assigned"], at)
        assert issue["status"] == expected


def test_image_removal_preserves_commands_and_links():
    assert (
        excerpt("Run it! See [docs](https://example.org) ![pic](https://example.org/i)")[0]
        == "Run it! See [docs](https://example.org)"
    )


@pytest.mark.parametrize(
    "link",
    ["https://githubXcom/a/b/pull/2", "https://github.com/a/../pull/3", "https://github.com/a/b/pull/1"],
)
def test_reject_unsafe_or_moved_pr(link):
    from collector.analysis import pull
    from collector.github_client import Failure

    class Client:
        def get(self, path):
            assert path == "/repos/a/b/pulls/1"
            return {"html_url": "https://github.com/a/b/pull/2"}, None

    with pytest.raises(Failure):
        pull(Client(), {"html_url": link}, "a/b", 2, "2026-12-24T00:00:00Z")
