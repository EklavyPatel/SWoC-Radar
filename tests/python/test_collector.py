import json
from types import SimpleNamespace
from unittest.mock import patch
import pytest
import requests
import responses
from collector.github_client import API, Client, Failure
from collector.registry import normalize, registry, structured, Links
from collector.storage import read, write, settings
from collector.main import collect, publish, scan, inventory_item, project_stars

AT = "2026-12-24T00:00:00Z"
PREV = "2026-12-23T00:00:00Z"
PROJECT = dict(full="demo/one", url="https://github.com/demo/one", id=92)
ROW = dict(
    id=1,
    title="Fix README",
    body="Add setup steps",
    created_at=PREV,
    updated_at=AT,
    number=1,
    labels=[],
    assignees=[],
    state="open",
    comments=0,
    locked=False,
)
META = dict(
    full_name="renamed/new", id=92, archived=False, disabled=False, private=False, has_issues=True
)
ARGS = SimpleNamespace(manual=True, refresh=True, render=False, urls=None)
URL = API + "/repos/demo/one"


@pytest.fixture(autouse=True)
def isolate(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("GITHUB_REPOSITORY", raising=False)
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    monkeypatch.setattr("collector.github_client.time.sleep", lambda t: None)
    write("config/repositories.json", [PROJECT["url"], PROJECT["url"] + ".git/"])


@pytest.mark.parametrize(
    "url",
    [
        "https://github.com.evil.com/a/b",
        "http://github.com/a/b",
        "https://github.com/../..",
        "https://github.com/a/b/issues",
        "https://github.com/a/b?x",
        "https://github.com@foo/a/b",
    ],
)
def test_urls(url):
    with pytest.raises(ValueError):
        normalize(url)


def test_directory():
    row = dict(owner="demo", repo="one", projectName="One", techStack=["Python"])
    assert len(structured("var PROJECTS = /*__PROJECTS__*/ " + json.dumps([row, row]) + ";")) == 1
    assert not structured("invalid")
    parser = Links()
    parser.feed('<a href="https://github.com/fake/a">Admin</a>')
    assert not parser.links
    write("config/repositories.json", [])
    assert registry(Client(), {"repos": [PROJECT]}, AT, ARGS) == [PROJECT]


@pytest.mark.parametrize(
    "change,active",
    [
        ({}, True),
        ({"archived": True}, False),
        ({"disabled": True}, False),
        ({"has_issues": False}, False),
    ],
)
@responses.activate
def test_registry(change, active):
    responses.get(URL, json={**META, **change})
    c = Client()
    result = registry(c, {}, AT, ARGS)
    assert len(result) == 1 and c.count == 1 and result[0]["active"] == active
    assert result[0]["full"] == "renamed/new"


@pytest.mark.parametrize("code,count", [(401, 1), (403, 1), (404, 1), (500, 3), (429, 3)])
@responses.activate
def test_error(code, count):
    responses.get(URL, status=code)
    c = Client()
    with pytest.raises(Failure):
        c.get(URL)
    assert c.count == count


@responses.activate
def test_rate_timeout():
    c = Client()
    responses.get(URL, body=requests.Timeout())
    with pytest.raises(Failure):
        c.get(URL)
    responses.reset()
    responses.get(URL, status=403, body="secondary rate limit", headers={"Retry-After": "3"})
    responses.get(URL, json={}, headers={"X-RateLimit-Remaining": "1"})
    c.get(URL)
    with pytest.raises(Failure):
        c.get(URL)


@responses.activate
def test_conditional():
    responses.get(URL, json=META, headers={"ETag": "one"})
    responses.get(URL, status=304)
    c = Client()
    assert c.get(URL) == c.get(URL)
    assert responses.calls[1].request.headers["If-None-Match"] == "one"


@responses.activate
def test_pagination(monkeypatch):
    c = Client()
    responses.get(
        URL + "/issues",
        json=[ROW, {"pull_request": None}],
        headers={"Link": f'<{URL}/issues?page=2>; rel="next"'},
    )
    responses.get(URL + "/issues?page=2", json=[ROW, dict(ROW, id=2)])
    rows, _, cp = scan(c, PROJECT, {}, {}, PREV)
    assert len(rows) == 2
    monkeypatch.setitem(settings, "pages", 1)
    with pytest.raises(Failure):
        scan(c, PROJECT, rows, cp, AT)
    assert cp["at"] == PREV


@responses.activate
def test_incremental():
    c = Client()
    path = URL + "/issues"
    responses.get(path, json=[])
    rows, _, cp = scan(c, PROJECT, {}, {}, PREV)
    assert not rows
    responses.get(path, json=[dict(ROW, assignees=[{"login": "x"}])])
    rows, _, cp = scan(c, PROJECT, rows, cp, AT)
    assert "since=" in responses.calls[-1].request.url
    responses.get(path, json=[ROW])
    rows, _, cp = scan(c, PROJECT, rows, cp, AT)
    assert rows[1]["unassigned"] == AT
    responses.get(path, json=[dict(ROW, state="closed")])
    rows, closed, cp = scan(c, PROJECT, rows, cp, AT)
    assert not rows and closed["1"] == AT
    responses.get(path, json=[ROW])
    assert scan(c, PROJECT, rows, cp, AT)[0][1]["status"] == "UNKNOWN"


@responses.activate
def test_snapshot(monkeypatch):
    c = Client()
    state = {}
    responses.get(URL, json=META)
    base = API + "/repos/renamed/new/issues"
    responses.get(base, json=[ROW])
    responses.get(base + "/1", json=ROW)
    responses.get(base + "/1/timeline", json=[])
    responses.get(API + "/repos/renamed/new/community/profile", json={"files": {}})
    data = collect(c, state, ARGS, PREV)
    assert data["issues"][0]["status"] == "LIKELY_AVAILABLE"
    publish(data, state)
    manifest = read("public/data/manifest.json")
    monkeypatch.setitem(settings, "candidates", 0)
    new = collect(c, state, ARGS, AT)
    assert new["issues"][0]["status"] == "UNKNOWN"
    with patch("collector.main.write", side_effect=OSError), pytest.raises(OSError):
        publish(new, state)
    assert read("public/data/manifest.json") == manifest


@pytest.mark.parametrize("locked,names", [(True, []), (False, ["on-hold"]), (False, ["not SWoC"])])
def test_block(locked, names):
    i = inventory_item(dict(ROW, locked=locked, labels=[dict(name=n) for n in names]), PROJECT, None, AT)
    assert i["status"] == "BLOCKED"


@responses.activate
def test_invalid_json():
    responses.get(URL, body="bad")
    with pytest.raises(Failure):
        Client().get(URL)
    with pytest.raises(Failure):
        Client().get("https://example.com/repos/demo/one")


@responses.activate
def test_failed_repository_preserves_checkpoint(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    client = Client()
    project = dict(PROJECT, active=True, source="manual", stack=[], language="Python")
    second = dict(project, id=2, full="demo/two", url="https://github.com/demo/two")
    item = inventory_item(ROW, project, None, PREV)
    item.update(complete=True, status="LIKELY_AVAILABLE", verified=PREV)
    state = {
        "repos": [project, second],
        "issues": [item],
        "checkpoints": {"92": {"at": PREV, "full": PREV}},
        "warning": "",
    }
    responses.get(URL + "/issues", status=404)
    responses.get(API + "/repos/demo/two/issues", json=[])
    with patch("collector.main.registry", return_value=state["repos"]):
        snap = collect(client, state, ARGS, AT)
    assert snap["coverage"]["failed"] == ["demo/one"]
    assert snap["issues"][0]["stale"] and snap["issues"][0]["status"] == "UNKNOWN"
    assert state["checkpoints"]["92"]["at"] == PREV


@responses.activate
def test_missing_timeline_never_green(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    responses.get(URL, json=META)
    base = API + "/repos/renamed/new/issues"
    responses.get(base, json=[ROW])
    responses.get(base + "/1", json=ROW)
    responses.get(base + "/1/timeline", status=403)
    snap = collect(Client(), {}, ARGS, AT)
    assert snap["coverage"]["pending"] == 1
    assert snap["issues"][0]["status"] == "UNKNOWN"


@responses.activate
def test_assignment_removed_on_timeline(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    responses.get(URL, json=META)
    base = API + "/repos/renamed/new/issues"
    responses.get(base, json=[ROW])
    responses.get(base + "/1", json=ROW)
    responses.get(base + "/1/timeline", json=[dict(event="unassigned", created_at=PREV)])
    snap = collect(Client(), {}, ARGS, AT)
    assert snap["issues"][0]["unassigned"] == PREV


@responses.activate
def test_shrink_guard_and_private():
    responses.get(URL, json=META)
    old = [dict(PROJECT, id=n) for n in range(5)]
    state = {"repos": old}
    assert registry(Client(), state, AT, ARGS) == old
    assert "reduced" in state["warning"]
    responses.get(URL, json=dict(META, private=True))
    assert registry(Client(), {}, AT, ARGS) == []


@responses.activate
def test_unavailable_entry_does_not_repeat_registry():
    c = Client()
    responses.get(URL, json=META)
    responses.get(API + "/repos/demo/missing", status=404)
    state = {}
    write("config/repositories.json", [PROJECT["url"], "https://github.com/demo/missing"])
    args = SimpleNamespace(manual=False, refresh=False, render=False, urls=None)
    with patch("collector.registry.directory", return_value={}):
        state["repos"] = registry(c, state, AT, args)
        assert registry(c, state, AT, args) == state["repos"]
    assert c.count == 2 and state["unavailable"] == ["demo/missing"]


@responses.activate
def test_missing_directory_project_keeps_last_complete_timestamp(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    project = dict(PROJECT, active=True, stack=[], language="Python")
    state = {"lastComplete": PREV, "warning": "", "unavailable": ["demo/missing"]}
    responses.get(URL + "/issues", json=[])
    with patch("collector.main.registry", return_value=[project]):
        assert collect(Client(), state, ARGS, AT)["coverage"]["lastComplete"] == PREV
        state["unavailable"] = []
        assert collect(Client(), state, ARGS, AT)["coverage"]["lastComplete"] == AT


@responses.activate
def test_star_count_optional(monkeypatch):
    client = Client()
    assert project_stars(client) is None and client.count == 0
    repo = "EklavyPatel/SWoC-Radar"
    monkeypatch.setenv("GITHUB_REPOSITORY", repo)
    for value in (0, 42, -1, True):
        responses.get(API + "/repos/" + repo, json={"full_name": repo, "stargazers_count": value})
    responses.get(API + "/repos/" + repo, status=404)
    assert [project_stars(client) for _ in range(5)] == [0, 42, None, None, None]


@responses.activate
def test_resume_fair_checks(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    monkeypatch.setitem(settings, "candidates", 1)
    state = {}
    responses.get(URL, json=META)
    path = API + "/repos/renamed/new/issues"
    responses.get(path, json=[ROW, dict(ROW, id=2, number=2)])
    responses.get(path, json=[])
    for n in [1, 2]:
        responses.get(path + f"/{n}/timeline", json=[])
    first = collect(Client(), state, ARGS, AT)
    assert first["coverage"]["deferred"] == 1
    assert "_pending" not in str(first["issues"]) and "_pending" in str(state["issues"])
    state["fairOffsets"] = {"1": "bad"}
    state["cursor"] = None
    second = collect(Client(), state, ARGS, AT)
    assert second["coverage"]["checked"] == 2 and second["coverage"]["reused"] == 1


@responses.activate
def test_pr_dedup_and_corrupt_checkpoint():
    c = Client()
    responses.get(URL + "/issues", json=[])
    scan(c, PROJECT, {}, {"at": "bad", "full": AT}, AT)
    assert "state=open" in responses.calls[0].request.url
    responses.get(URL + "/pulls/8", json={"id": 8})
    for _ in range(2):
        assert c.get("/repos/demo/one/pulls/8")[0]["id"] == 8
    assert c.count == 2


@responses.activate
def test_v2_migration_and_publication(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    state = {}
    responses.get(URL, json=META)
    path = API + "/repos/renamed/new/issues"
    responses.get(
        path, json=[dict(ROW, user={"id": 137}, body="Run `npm test`", labels=[{"name": "SWoC-7"}])]
    )
    responses.get(path, json=[])
    responses.get(path + "/1/timeline", json=[])
    snap = collect(Client(), state, ARGS, AT)
    publish(snap, state)
    saved = read("public/data/snapshots/" + snap["id"] + ".json")
    item = saved["issues"][0]
    assert item["description"] == "Run `npm test`" and item["program"] == ["SWoC-7"]
    assert not any(k.startswith("_") for k in item)
    assert saved["repos"][0]["response"]["sampled"] == 0
    state["ruleVersion"] = 3
    state["issues"][0]["labels"] = ["not swoc"]
    updated = collect(Client(), state, ARGS, AT)
    assert updated["issues"][0]["status"] == "BLOCKED"
    assert updated["issues"][0]["excluded"]


@responses.activate
def test_resume_after_comment_drift(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    state = {}
    responses.get(URL, json=META)
    path = API + "/repos/renamed/new/issues"
    responses.get(path, json=[dict(ROW, comments=1)])
    responses.get(path, json=[])
    responses.get(path + "/1/timeline", json=[])
    responses.get(path + "/1/comments", json=[])
    responses.get(path + "/1", json=ROW)
    first = collect(Client(), state, ARGS, AT)
    assert first["coverage"]["failuresByStage"] == {"comments": 1}
    assert first["coverage"]["checked"] == 0 and state["issues"][0]["_retryState"]
    second = collect(Client(), state, ARGS, AT)
    assert second["coverage"]["checked"] == 1 and second["issues"][0]["comments"] == 0
    assert "_retryState" not in state["issues"][0]
    third = collect(Client(), state, ARGS, AT)
    assert third["coverage"]["reused"] == 1 and not third["coverage"]["attempts"]


@responses.activate
def test_persistent_comment_discrepancy_is_pending(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    state = {}
    responses.get(URL, json=META)
    path = API + "/repos/renamed/new/issues"
    stale = dict(ROW, comments=1)
    responses.get(path, json=[stale])
    responses.get(path, json=[])
    responses.get(path, json=[])
    responses.get(path, json=[dict(ROW, updated_at="2026-12-24T06:00:00Z")])
    responses.get(path + "/1/timeline", json=[])
    responses.get(path + "/1/comments", json=[])
    responses.get(path + "/1", json=stale)
    for h in [0, 2]:
        first = collect(Client(), state, ARGS, f"2026-12-24T0{h}:00:00Z")
        assert first["coverage"]["failuresByStage"] == {"comments": 1}
    waiting = collect(Client(), state, ARGS, "2026-12-24T04:00:00Z")
    assert waiting["coverage"]["cooling"] == 1 and not waiting["coverage"]["checked"]
    assert waiting["coverage"]["attempts"] == 0 and waiting["issues"][0]["status"] == "UNKNOWN"
    resumed = collect(Client(), state, ARGS, "2026-12-24T06:00:00Z")
    assert resumed["coverage"]["checked"] == 1 and not resumed["coverage"]["cooling"]


@responses.activate
def test_legacy_reconciliation_and_reuse(monkeypatch):
    monkeypatch.setitem(settings, "guideChecks", 0)
    state = {}
    responses.get(URL, json=META)
    path = API + "/repos/renamed/new/issues"
    raw = dict(ROW, body="Run `npm run build` in `src/App.tsx`.")
    responses.get(path, json=[raw])
    responses.get(path + "/1/timeline", json=[])
    first = collect(Client(), state, ARGS, AT)["issues"][0]
    item = state["issues"][0]
    item.pop("descriptionVersion")
    item["description"] = "Run in ."
    item.pop("preview")
    next_run = collect(Client(), state, ARGS, AT)
    assert next_run["coverage"]["migrationScans"] == 1
    assert "state=open" in responses.calls[-1].request.url
    assert next_run["issues"][0]["preview"] == "Run npm run build in src/App.tsx."
    assert next_run["issues"][0]["evidence"] == first["evidence"]
    assert next_run["coverage"]["attempts"] == 0
    with patch("collector.main.fields", side_effect=AssertionError):
        again = collect(Client(), state, ARGS, AT)
    assert not again["coverage"]["migrationScans"] and "since=" in responses.calls[-1].request.url
    assert not again["coverage"]["descriptionsPending"]


def test_migration_backlog_no_ten_project_limit():
    from collector.migration import targets, pending

    old = {n: {n: {"id": n, "_author": 1}} for n in range(120)}
    assert len(targets(old, 0)) == 120
    empty = inventory_item(dict(ROW, body=None), PROJECT, None, AT)
    assert not pending(empty) and empty["preview"] == empty["description"] == ""
    missing = ROW.copy()
    del missing["body"]
    with pytest.raises(ValueError):
        inventory_item(missing, PROJECT, old[0][0], AT)
    assert pending(old[0][0])
