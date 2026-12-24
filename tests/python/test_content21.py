import pytest
from collector.content import excerpt, preview, searchable, technology_text
from collector.analysis import clean


@pytest.mark.parametrize(
    "raw,want",
    [
        (
            "Run `npm run build` before executing `npm test`.",
            "Run npm run build before executing npm test.",
        ),
        ("Update `src/App.tsx` and `src/api/client.ts`.", "Update src/App.tsx and src/api/client.ts."),
        (
            "Validate the `is_active` field before calling `save()`.",
            "Validate the is_active field before calling save().",
        ),
        ("Send a request to `/api/v1/users`.", "Send a request to /api/v1/users."),
        ("``a ` b``", "a ` b"),
        (r"\`x\`", "`x`"),
        ("Fix #123", "Fix #123"),
        ("Use `ABC_DEF`", "Use ABC_DEF"),
        ("[read docs](https://example.org)", "read docs"),
        ("**Hello** λ", "Hello λ"),
        ("## Problem\nA\n## Acceptance criteria\nB", "A"),
        ("- [ ] task", "[ ] task"),
        ("1. fix\n2. test", "fix test"),
        ("A|B\n---|---\nx|y", "A B x y"),
        ("one\n```py\nf()\n```\ntwo", "one Code example in full issue. two"),
        ("<!--note-->Hello", "Hello"),
        ("....", ""),
        ("", ""),
        (None, ""),
        ("![x](https://a.b)", ""),
        ("  a   b  ", "a b"),
        ("a\n\nb", "a b"),
        ("Please fill this in\n\nReal problem", "Real problem"),
        ("## Goal\n`repoherd review 123` opens.", "repoherd review 123 opens."),
        ("Fix `axios.post()`", "Fix axios.post()"),
        ("Fix `broken", "Fix `broken"),
        ("**Fix** [`a.py`](https://x)", "Fix a.py"),
    ],
)
def test_preview(raw, want):
    assert preview(raw) == want


def test_contexts():
    text = "Run `npm test`\n\n## Installation\nDjango\n```\nI am working on this\n```"
    assert "npm test" in searchable(text)
    assert "Django" not in technology_text(text)
    assert "working" not in clean(text)
    assert "claim" not in clean("> claim")
    assert len(preview("foo " * 200)) <= 240 and preview("foo " * 200).endswith("…")
    assert excerpt("foo " * 200)[1]


def test_recover_matching_cached_content_only(tmp_path):
    from collector.migration import recover, pending
    from collector.storage import write

    i = dict(
        id=12,
        url="https://github.com/a/b/issues/2",
        updated="2026-12-01T00:00:00Z",
        title="Build",
        complete=True,
        description="Run .",
    )
    source = dict(
        id=12, html_url=i["url"], updated_at=i["updated"], title=i["title"], body="Run `npm test`."
    )
    for extra in [
        dict(updated_at="old"),
        dict(html_url="https://bad.invalid"),
        dict(pull_request={}),
        dict(body=5),
    ]:
        write(tmp_path / "entry", {"data": [{**source, **extra}]})
        assert not recover([i], tmp_path) and pending(i)
    write(tmp_path / "entry", {"data": [source]})
    assert recover([i], tmp_path) == 1 and i["preview"] == "Run npm test." and i["complete"]
    assert not recover([i], tmp_path) and not pending(i)


@pytest.mark.parametrize(
    "text,yes,no",
    [
        ("server.py pytest pip", ["Python"], ["pandas"]),
        ("pd.read_csv and np.array", ["pandas", "NumPy"], ["Java"]),
        ("pandas.DataFrame and ndarray", ["pandas", "NumPy"], []),
        ("CSV parser", [], ["pandas", "Python", "C"]),
        ("JavaScript file", ["JavaScript"], ["Java"]),
        ("C++ code and C#", ["C++", "C#"], ["C"]),
        ("Node.js runtime", ["Node.js"], ["JavaScript"]),
        ("users react to changes", [], ["React", "R"]),
        ("src/Button.tsx useEffect", ["TypeScript", "React"], ["JavaScript"]),
        ("main.js", ["JavaScript"], ["Java"]),
        ("React component and file.css", ["CSS", "React"], []),
        ("Spring Boot", ["Java", "Spring Boot"], []),
        ("Document setup", [], ["Python", "JavaScript"]),
        ("FastAPI schema", ["Python", "FastAPI"], []),
    ],
)
def test_tech(text, yes, no):
    from collector.technology import evidence

    detected = evidence(text, "## Installation\nDjango\n\n```js\nnp.array\n```", [])
    assert set(yes) <= detected.keys() and not set(no).intersection(detected)


def test_label_priority():
    from collector.technology import evidence

    assert evidence("app.py", "Python code", ["Python"]) == {"Python": "label"}


def test_negative_program_and_skill_aliases():
    from collector.analysis import eligibility
    from collector.technology import evidence

    assert eligibility(["WOCS", "SWoC25", "winter", "swoc-6"], "a/b") == ([], False)
    assert eligibility(["SWoC27", "SWoC'26", "SWoC'27"], "a/b") == (
        ["SWoC27", "SWoC'26", "SWoC'27"],
        False,
    )
    assert eligibility(["SWoC_season: 7"], "a/b") == (["SWoC_season: 7"], False)
    assert "Machine Learning" not in evidence("ML-DSA", "", [])
