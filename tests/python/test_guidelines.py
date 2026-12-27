import base64
import json

import pytest

from collector.github_client import Failure
from collector.guidelines import (
    DISCUSS,
    EXISTING,
    IDEAS,
    UNKNOWN,
    classify,
    enrich_guidelines,
    signals,
)
from collector.storage import settings

NOW = "2026-12-27T05:00:00Z"
LATER = "2027-01-04T05:00:00Z"
PROJECT = dict(id=99, full="a/b", branch="main", active=True, url="https://github.com/a/b")


@pytest.mark.parametrize(
    ("text", "mode"),
    [
        ("New ideas are welcome", IDEAS),
        ("Suggest a feature", IDEAS),
        ("Contributions of new examples are welcome", IDEAS),
        ("Propose your own issue", IDEAS),
        ("Open an issue with your idea", IDEAS),
        ("Don’t bundle multiple tools into one PR.\nPropose a new tool", IDEAS),
        ("Discuss your proposal before implementation", DISCUSS),
        ("Discuss changes before opening an issue", DISCUSS),
        ("Only work on assigned issues", EXISTING),
        ("Do not create new issues", EXISTING),
        ("Work only on issues assigned to you", EXISTING),
        ("This bot can suggest a feature", UNKNOWN),
        ("You do not need to discuss first", UNKNOWN),
        ("Suggest improvements", IDEAS),
        ("We welcome ideas.\nWe are not accepting feature requests", UNKNOWN),
        ("Contributions welcome", UNKNOWN),
        ("Feature requests are currently closed", UNKNOWN),
        ("Do not open unsolicited pull requests", UNKNOWN),
        ("New ideas are not welcome", UNKNOWN),
        ("Don't suggest improvements", UNKNOWN),
        ("Report a bug or file a security issue", UNKNOWN),
        ("## Ideas board\nSuggest a feature", UNKNOWN),
        ("The example says “New ideas are welcome”", UNKNOWN),
        ("~~~md\nSuggest a feature\n~~~\n> Propose a new tool", UNKNOWN),
        ("<pre>Suggest improvements</pre>", UNKNOWN),
        ("We welcome new ideas.\nFeature requests are closed.", UNKNOWN),
        ("Propose a new tool\nOnly work on assigned issues", UNKNOWN),
    ],
)
def test_rules(text, mode):
    docs = {"README.md": list(signals("README.md", text))}
    result = classify(PROJECT, docs, NOW)
    assert result["mode"] == mode
    if mode != UNKNOWN:
        assert result["excerpt"] and result["checked"] == NOW and result["rule"] == 1


def test_missing_and_weak():
    path = ".github/ISSUE_TEMPLATE/feature_request.yml"
    assert not list(signals(path, "Suggest a feature"))
    assert classify(PROJECT, {}, NOW)["mode"] == UNKNOWN
    docs = {"CONTRIBUTING.md": [(DISCUSS, "Discuss first")], "README.md": [(IDEAS, "Propose ideas")]}
    assert classify(PROJECT, docs, NOW)["conflict"]["source"] == "README.md"


class Mock:
    deadline = float("inf")
    budget = 3200
    count = 0
    remaining = 200
    fail = False
    revision = "a"
    body = "New ideas are welcome"

    def get(self, url):
        self.count += 1
        if self.fail:
            raise Failure("rate limited")
        if "trees/" in url:
            tree = [
                dict(path="docs/Contributing.md", type="blob", sha=self.revision * 40),
                dict(path=".github/ISSUE_TEMPLATE/feature.yml", type="blob", sha="b" * 40),
                dict(path="docs/other.md", type="blob", sha="c" * 40),
            ]
            return {"tree": tree}, None
        data = base64.b64encode((self.body + "\nprivate unrelated line").encode()).decode()
        return dict(encoding="base64", content=data), None


def test_zero_issues_reuse_update_and_stale():
    c, p, state = Mock(), PROJECT.copy(), {}
    enrich_guidelines(c, [p], state, NOW)
    assert c.count == 3 and p["contribution"]["mode"] == IDEAS
    assert "private unrelated" not in json.dumps([p, state])
    enrich_guidelines(c, [p], state, NOW)
    assert c.count == 3
    enrich_guidelines(c, [p], state, LATER)
    assert c.count == 4
    previous = p["contribution"]
    c.fail = True
    stale = "2027-02-01T00:00:00Z"
    enrich_guidelines(c, [p], state, stale)
    assert p["contribution"] == previous and previous["expires"] < stale
    c.fail, c.revision, c.body = False, "d", "Only work on assigned issues"
    enrich_guidelines(c, [p], state, stale)
    assert c.count == 7 and p["contribution"]["mode"] == EXISTING


def test_budget_and_resume(monkeypatch):
    c, p, state = Mock(), PROJECT.copy(), {}
    c.remaining = settings["reserve"]
    enrich_guidelines(c, [p], state, NOW)
    assert c.count == 0
    c.remaining, c.deadline = 500, 0
    enrich_guidelines(c, [p], state, NOW)
    assert c.count == 0
    c.deadline = float("inf")
    monkeypatch.setitem(settings, "guidelineRequests", 1)
    for i in range(3):
        enrich_guidelines(c, [p], state, NOW)
        assert c.count == i + 1 and c.budget == 3200
    assert p["contribution"]["mode"] == IDEAS
    p["full"] = "a/renamed"
    enrich_guidelines(c, [p], state, NOW)
    assert "contribution" not in p
    enrich_guidelines(c, [dict(active=True)], state, NOW)
    assert c.count == 4


def test_optional_checks_cannot_consume_reserved_or_issue_budget(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import patch

    from collector.github_client import Client
    from collector.main import collect

    monkeypatch.setitem(settings, "guideChecks", 0)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    args = SimpleNamespace(manual=False, refresh=False, urls=None, render=False)
    c = Client(budget=1)
    project = dict(PROJECT, stack=[], language="Python")

    def pages(*args, **kwargs):
        c.count += 1
        return []

    with (
        patch("collector.main.registry", return_value=[project]),
        patch.object(c, "pages", pages),
        patch.object(c, "get", side_effect=AssertionError("no spare requests")),
    ):
        snapshot = collect(c, {"warning": ""}, args, NOW)
    assert c.count == 1
    assert snapshot["repos"][0]["active"] and not snapshot["issues"]
    assert not snapshot["coverage"]["failed"]


def test_reviewed_destinations_fall_back_to_public_guidance():
    from collector.guidelines import REVIEWS

    for review in REVIEWS.values():
        p = dict(PROJECT, id=review["id"], full=review["full"])
        p["url"], rest = review["url"].split("/blob/")
        p["branch"] = rest.split("/")[0]
        docs = {review["source"]: [(review["mode"], review["excerpt"])]}
        template = review["destination"].partition("template=")[2]
        if template:
            assert "destination" not in classify(p, docs, review["checked"])
            docs[".github/ISSUE_TEMPLATE/" + template] = []
        assert classify(p, docs, review["checked"]) == review
        assert "destination" not in classify(p, docs, review["expires"])
        docs[".github/ISSUE_TEMPLATE/config.yml"] = []
        if not template:
            assert "destination" not in classify(p, docs, review["checked"])
        docs["docs/CONTRIBUTING.md"] = [(EXISTING, "Only work on existing issues")]
        assert classify(p, docs, review["checked"])["mode"] == UNKNOWN
