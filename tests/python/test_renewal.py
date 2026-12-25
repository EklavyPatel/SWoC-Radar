from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from collector.github_client import Client, Failure
from collector.main import collect, inventory_item
from collector.queueing import renewal
from collector.storage import age, settings

NOW = "2026-12-25T16:00:00Z"
START = "2026-12-25T00:00:00Z"
OLD = "2026-12-24T16:00:00Z"
PROJECT = dict(
    id=1,
    active=True,
    full="org/test",
    url="https://github.com/org/test",
    stack=[],
    language="Python",
)


def raw(number):
    return dict(
        id=number,
        number=number,
        title="Fix docs",
        body="",
        comments=0,
        assignees=[],
        labels=[],
        created_at=OLD,
        updated_at=OLD,
        locked=False,
        state="open",
    )


def issue(number, verified=START):
    item = inventory_item(raw(number), PROJECT, None, verified)
    item.update(complete=True, verified=verified, status="LIKELY_AVAILABLE", evidence=[])
    return item


def run(monkeypatch, items, cap=1, failure=False):
    monkeypatch.setitem(settings, "guideChecks", 0)
    monkeypatch.setitem(settings, "candidates", cap)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    state = dict(
        warning="",
        ruleVersion=6,
        issues=items,
        checkpoints={"1": dict(at=START, full=START)},
    )
    client = Client()

    def pages(path, **kwargs):
        if failure and path.endswith("/timeline"):
            raise Failure("comment count changed")
        return []

    client.pages = pages
    with patch("collector.main.registry", return_value=[PROJECT.copy()]):
        return collect(client, state, SimpleNamespace(), NOW)


def test_staggered_full_checks_and_coalescing():
    at = "2026-12-25T12:00:00Z"
    assert renewal(issue(5), at) is None
    assert renewal(issue(4), at) == (12, False)
    assert renewal(issue(5), NOW) == (8, False)
    assert renewal(issue(5, OLD), NOW) == (0, False)
    item = issue(5)
    item.update(prChecked=START, evidence=[dict(kind="linked", at=START)])
    assert renewal(item, NOW)[1] is False


def test_overdue_first_and_skipped_renewals_stay_fresh(monkeypatch):
    result = run(monkeypatch, [issue(1), issue(2, OLD)])
    early, expired = result["issues"]
    assert early["complete"] and early["verified"] == START
    assert expired["verified"] == NOW
    assert result["coverage"]["deferred"] == 0
    assert result["coverage"]["reused"] == 1


def test_earliest_expiry_first(monkeypatch):
    first, second = run(monkeypatch, [issue(1), issue(2, "2026-12-24T21:00:00Z")])["issues"]
    assert first["verified"] == START and second["verified"] == NOW


@pytest.mark.parametrize("hours", [4, 8])
def test_pr_only_does_not_extend_discussion(monkeypatch, hours):
    checked = f"2026-12-25T{16 - hours:02d}:00:00Z"
    item = issue(3, "2026-12-25T08:00:00Z")
    url = PROJECT["url"] + "/pull/5"
    item.update(prChecked=checked, evidence=[dict(kind="linked", url=url, at=checked)])
    with patch("collector.queueing.pull", return_value=("linked", url, NOW, False)) as pull:
        result = run(monkeypatch, [item])
    pull.assert_called_once()
    refreshed = result["issues"][0]
    assert refreshed["verified"] == "2026-12-25T08:00:00Z"
    assert refreshed["prChecked"] == NOW and refreshed["status"] == "LINKED_OPEN_PR"


def test_no_capacity_never_extends_evidence(monkeypatch):
    result = run(monkeypatch, [issue(1), issue(2, OLD)], cap=0)
    early, expired = result["issues"]
    assert early["complete"] and early["verified"] == START
    assert not expired["complete"] and expired["status"] == "UNKNOWN"
    assert result["coverage"]["deferred"] == 1


def test_inconsistent_renewal_cannot_remain_available(monkeypatch):
    result = run(monkeypatch, [issue(1)], failure=True)
    item = result["issues"][0]
    assert not item["complete"] and item["status"] == "UNKNOWN"
    assert item["verified"] == START


def test_rolling_renewal_across_missed_runs(monkeypatch):
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    monkeypatch.setitem(settings, "guideChecks", 0)
    monkeypatch.setitem(settings, "candidates", 12)
    items = [issue(n) for n in range(1, 31)]
    for item in items[:12]:
        url = PROJECT["url"] + f"/pull/{item['id']}"
        item.update(prChecked=START, evidence=[dict(kind="linked", url=url, at=START)])
    state = dict(
        warning="",
        ruleVersion=6,
        issues=items,
        checkpoints={"1": dict(at=START, full=START)},
    )

    def pages(path, **kwargs):
        if path.endswith("/timeline"):
            n = int(path.split("/")[-2])
            if n <= 12:
                ref = dict(html_url=PROJECT["url"] + f"/pull/{n}", pull_request={})
                return [dict(event="cross-referenced", source=dict(issue=ref))]
        return []

    def pull(client, ref, full, number, at):
        return "linked", ref["html_url"], at, False

    client = Client()
    client.pages = pages
    client.get = lambda path: (raw(int(path.split("/")[-1])), None)
    start = datetime.fromisoformat(START)
    with (
        patch("collector.main.registry", return_value=[PROJECT.copy()]),
        patch("collector.queueing.pull", pull),
        patch("collector.analysis.pull", pull),
    ):
        for hour in range(1, 73):
            now = (start + timedelta(hours=hour)).isoformat()
            for item in state["issues"]:
                assert item["complete"] and age(item["verified"], now) * 24 < 24
                if item["id"] <= 12:
                    assert age(item["prChecked"], now) * 24 < 8
            if hour not in (10, 11, 12, 28, 29, 53, 54, 55):
                collect(client, state, SimpleNamespace(), now)
