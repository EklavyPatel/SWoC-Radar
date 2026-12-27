"""Regression coverage for maintainer-created issues in SWoC Radar #1."""

from copy import deepcopy
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from collector.github_client import Client
from collector.main import collect, inventory_item
from collector.responses import VERSION, aggregate, migrate_responses, observe
from collector.storage import settings, write

NOW = "2026-12-27T13:08:00Z"
CREATED = "2026-11-03T17:08:13Z"
START = "2026-11-07T03:44:29Z"
ANSWER = "2026-11-07T10:05:23Z"
LATER = "2026-12-26T12:00:00Z"
REPO = "GianlucaBave/murmury"
PROJECT = dict(id=1, full=REPO, url="https://github.com/" + REPO, active=True, stack=[], language="")


def issue(role="OWNER", number=13):
    return dict(
        repo=1,
        id=number,
        number=number,
        _author=1,
        _association=role,
        created=CREATED,
        complete=True,
        stale=False,
        url=PROJECT["url"] + "/issues/" + str(number),
        updated=LATER,
    )


def comment(key, uid, role, when, body="A human comment"):
    return dict(
        id=key,
        user=dict(id=uid, type="User"),
        author_association=role,
        created_at=when,
        updated_at=when,
        body=body,
    )


def stats(items, at=NOW):
    project = PROJECT.copy()
    aggregate([project], items, at)
    return project["response"]


@pytest.fixture
def murmury():
    # Public issue 13, first exchange. Only timestamps and roles reproduced.
    return [comment(1, 2, "CONTRIBUTOR", START), comment(2, 1, "OWNER", ANSWER)]


def test_contributor_original_clock_and_own_followups():
    item = issue("NONE")
    observe(item, [comment(1, 1, "MEMBER", START), comment(2, 2, "OWNER", ANSWER)], NOW)
    assert item["teamReply"] and item["_reply"].startswith(ANSWER[:-1])
    assert item["_responseStart"].startswith(CREATED[:-1])
    observe(item, [], NOW)
    assert not item["teamReply"] and stats([item])["sampled"] == 1


@pytest.mark.parametrize("role", ["OWNER", "MEMBER", "COLLABORATOR"])
def test_maintainer_only_excluded(role):
    items = [issue(role, n) for n in range(10)]
    for i in items:
        observe(i, [comment(1, 1, role, START), comment(2, 4, "MEMBER", ANSWER)], NOW)
        assert "teamReply" not in i
    result = stats(items)
    assert result["sampled"] == result["eligible"] == 0 and "rate" not in result


@pytest.mark.parametrize("uid", [1, 3])
def test_murmury_owner_or_teammate_once(murmury, uid):
    item = issue()
    other = comment(3, 4, "NONE", "2026-11-07T09:00:00Z")
    final = comment(4, 5, "COLLABORATOR", LATER)
    first, reply = murmury
    reply["user"]["id"] = uid
    item["comments"] = 4
    observe(item, [final, reply, other, first, reply, first], NOW)
    assert item["teamReply"] and item["_responseStart"].startswith(START[:-1])
    assert item["_reply"].startswith(ANSWER[:-1]) and item["_latest"].startswith(LATER[:-1])
    assert stats([item, item])["sampled"] == 1


def test_strictly_after_and_minimum_age():
    item = issue()
    observe(
        item,
        [comment(1, 1, "OWNER", CREATED), comment(2, 2, "NONE", LATER), comment(3, 1, "OWNER", LATER)],
        NOW,
    )
    assert "teamReply" not in item and stats([item])["sampled"] == 0
    result = stats([item], "2026-12-28T12:00:00Z")
    assert result["sampled"] == 1 and result["responded"] == 0 and not item["teamReply"]


def test_automated_interactions_excluded():
    item = issue()
    c = comment(1, 2, "NONE", START)
    for row in [
        dict(c, user=dict(type="Bot", id=2)),
        dict(c, user=dict(login="tool[bot]", id=2)),
        dict(c, performed_via_github_app={"id": 7}),
        dict(c, body="Welcome to our repository"),
        dict(c, body="   "),
    ]:
        observe(item, [row, comment(2, 1, "OWNER", ANSWER)], NOW)
        assert stats([item])["sampled"] == 0


def test_missing_and_unreliable_interactions(murmury):
    first, reply = murmury
    for row in [
        dict(reply, user=None),
        dict(reply, user=dict(id=101, login="ghost")),
        dict(reply, author_association=None),
        dict(reply, created_at="bad"),
        dict(reply, created_at="2031-01-01T00:00:00Z"),
        dict(reply, created_at="2020-01-01T00:00:00Z"),
    ]:
        item = issue()
        observe(item, [first, row], NOW)
        assert "teamReply" not in item and stats([item])["incomplete"] == 1
    item = issue(None)
    observe(item, murmury, NOW)
    assert "teamReply" not in item and stats([item])["missingAuthor"] == 1
    item = dict(issue(), comments=2)
    observe(item, [first, first], NOW)
    assert "teamReply" not in item
    observe(item, murmury, NOW)
    for overrides in (dict(stale=True), dict(complete=False)):
        assert stats([dict(item, **overrides)])["sampled"] == 0


def test_threshold_and_eligible_sample_before_limit(murmury):
    items = []
    for n in range(10):
        item = issue(number=n)
        observe(item, murmury if n < 7 else murmury[:1], NOW)
        items.append(item)
    assert "rate" not in stats(items[:9])
    for n in range(settings["responseLimit"] + 1):
        item = dict(issue(number=n + 100), created="2026-12-15T00:00:00Z")
        observe(item, [], NOW)
        items.append(item)
    result = stats(items)
    assert result["eligible"] == result["sampled"] == 10
    assert result["responded"] == 7 and result["rate"] == 0.7
    assert result["medianHours"] == 6.3 and result["latest"] == ANSWER


def test_old_team_issue_recent_interaction_still_in_window(murmury):
    item = dict(issue(), created="2024-01-01T00:00:00Z")
    observe(item, murmury, NOW)
    assert stats([item])["sampled"] == 1
    assert stats([item], "2027-03-01T00:00:00Z")["sampled"] == 0


def test_migration_from_matching_cache_or_defer(tmp_path, murmury):
    item = dict(issue(), teamReply=False, comments=2, status="ASSIGNED", description="original")
    del item["_association"]
    raw = dict(
        id=13,
        user={"id": 1},
        html_url=item["url"],
        updated_at=LATER,
        author_association="OWNER",
        comments=2,
    )
    write(tmp_path / "inventory", dict(data=[raw]))
    for row in murmury:
        row["html_url"] = item["url"] + "#issuecomment-" + str(row["id"])
    write(tmp_path / "timeline", dict(data=murmury))
    missing = dict(item, url=PROJECT["url"] + "/issues/50", id=50)
    migrate_responses([item, missing], NOW, float("inf"), tmp_path)
    assert item["teamReply"] and item["_responseVersion"] == VERSION
    assert "teamReply" not in missing and missing["_responsePending"]
    assert (
        missing["complete"] and missing["status"] == "ASSIGNED" and missing["description"] == "original"
    )
    original = deepcopy(item)
    write(tmp_path / "timeline", dict(data=[]))
    migrate_responses([item], NOW, float("inf"), tmp_path)
    assert item == original


def test_inventory_and_incremental_migration_no_extra_requests(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    monkeypatch.setitem(settings, "guideChecks", 0)
    raw = dict(
        id=13,
        number=13,
        title="Fix docs",
        body="",
        comments=0,
        assignees=[],
        labels=[],
        created_at=CREATED,
        updated_at=LATER,
        locked=False,
        state="open",
        user={"id": 1},
        author_association="OWNER",
    )
    old = inventory_item(raw, PROJECT, None, NOW)
    assert old.pop("_association") == "OWNER"
    old.update(complete=True, verified=NOW, evidence=[], teamReply=False, status="LIKELY_AVAILABLE")
    state = dict(warning="", ruleVersion=6, issues=[old], checkpoints={"1": dict(at=NOW, full=NOW)})
    project = dict(PROJECT, contribution={"mode": "IDEAS_WELCOME"})
    client = Client()
    with (
        patch("collector.main.registry", return_value=[project]),
        patch.object(client, "get", side_effect=AssertionError("extra request")),
        patch.object(client, "pages", return_value=[raw]) as pages,
    ):
        data = collect(client, state, SimpleNamespace(), NOW)
    assert pages.call_count == 1
    public = data["issues"][0]
    assert public["complete"] and public["status"] == "LIKELY_AVAILABLE"
    assert "teamReply" not in public and not any(k.startswith("_") for k in public)
    assert state["issues"][0]["_association"] == "OWNER"
    assert data["repos"][0]["contribution"] == project["contribution"]
    assert data["repos"][0]["response"]["sampled"] == 0


def test_positive_survives_an_unavailable_later_account(murmury):
    item = issue()
    observe(item, [*murmury, dict(comment(3, 3, "NONE", LATER), user=None)], NOW)
    assert item["teamReply"] and stats([item])["responded"] == 1


def test_legacy_false_does_not_publish_without_reanalysis():
    items = [dict(issue(number=n), teamReply=False) for n in range(10)]
    result = stats(items)
    assert "rate" not in result and result["sampled"] == 0
    assert all(i["_responsePending"] and "teamReply" not in i for i in items)
