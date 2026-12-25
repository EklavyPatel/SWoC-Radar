from types import SimpleNamespace
from unittest.mock import Mock, patch

import pytest

from collector.github_client import Client, Failure
from collector.main import collect
from collector.registry import registry
from collector.storage import settings

AT = "2026-12-25T02:00:00Z"
BEFORE = "2026-12-25T00:00:00Z"
ARGS = SimpleNamespace(manual=False, refresh=False, urls=None, render=False)
META = dict(id=2, full_name="new/name", private=False, archived=False, disabled=False, has_issues=True)


def test_discover_between_daily_reconciliations():
    state = dict(registryAt=BEFORE, repos=[dict(full="old/name", id=1)], unavailable=["gone/name"])
    client = Mock()
    client.get.return_value = META, None
    sources = {n: dict(source="directory") for n in ("old/name", "gone/name", "original/name")}
    with (
        patch("collector.registry.directory", return_value=sources),
        patch("collector.registry.read", return_value=[]),
    ):
        state["repos"] = registry(client, state, AT, ARGS)
        assert [p["full"] for p in state["repos"]] == ["old/name", "new/name"]
        assert registry(client, state, AT, ARGS) == state["repos"]
        client.get.assert_called_once_with("/repos/original/name")
        assert state["registryAt"] == BEFORE
        assert state["unavailable"] == ["gone/name"]
        registry(client, state, "2026-12-26T00:00:00Z", ARGS)
        assert client.get.call_count == 4


def test_directory_and_transient_failures_retry():
    state = dict(registryAt=BEFORE, repos=[dict(full="old/name", id=1)], discovered=1)
    client = Mock()
    client.get.side_effect = [Failure("budget"), (META, None)]
    sources = {"new/name": dict(source="directory")}
    with (
        patch("collector.registry.directory", side_effect=[Failure("offline"), sources, sources]),
        patch("collector.registry.read", return_value=[]),
    ):
        for _ in range(2):
            assert registry(client, state, AT, ARGS) == state["repos"]
            assert state["warning"]
        assert len(registry(client, state, AT, ARGS)) == 2
        assert not state["warning"]


@pytest.mark.parametrize("remaining, checked", [(5000, 1550), (settings["reserve"] + 1, 0)])
def test_backlog_and_quota(monkeypatch, remaining, checked):
    monkeypatch.setitem(settings, "guideChecks", 0)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    client = Client()
    client.remaining = remaining
    project = dict(
        id=1,
        active=True,
        full="org/test",
        url="https://github.com/org/test",
        stack=[],
        language="Python",
    )
    rows = [
        dict(
            id=n,
            number=n,
            title="Fix docs",
            body="",
            comments=1,
            assignees=[],
            labels=[],
            created_at=AT,
            updated_at=AT,
            locked=False,
            state="open",
        )
        for n in range(1, 1551)
    ]

    def pages(path, **kwargs):
        client.count += 1
        client.remaining -= 1
        if path.endswith("/comments"):
            return [dict(id=1, created_at=AT, user={"type": "Bot"})]
        return rows if path.endswith("/issues") else []

    with patch("collector.main.registry", return_value=[project]), patch.object(client, "pages", pages):
        snapshot = collect(client, {"warning": ""}, ARGS, AT)
    assert snapshot["coverage"]["checked"] == checked
    assert snapshot["coverage"]["deferred"] == len(rows) - checked
    assert snapshot["coverage"]["available"] == checked
