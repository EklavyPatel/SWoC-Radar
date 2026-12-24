"""Display, search and technical context are deliberately separate from claim text."""

import re
from markdown_it import MarkdownIt

VERSION = 3
parser = MarkdownIt("commonmark").enable("table")
summary = {
    "summary",
    "problem",
    "description",
    "overview",
    "goal",
    "problem statement",
    "issue description",
    "what happened",
}
boilerplate = re.compile(
    r"^(?:please (?:fill|provide|describe)|describe (?:the bug|the issue)|a clear and concise description|delete this|remove this|check all that apply)",
    re.I,
)


def excerpt(body):
    source = re.sub(r"<!--[\s\S]*?(?:-->|$)", "", body or "")
    source = re.sub(r"!\[[^\n\]]*\]\([^\n)]*\)", "", source).strip()
    if len(source) <= 650:
        return source, False
    cut = source[:650]
    end = max(cut.rfind(" "), cut.rfind("\n"))
    return (cut[:end] if end >= 560 else cut).rstrip(), True


def searchable(text):
    return " ".join(re.sub(r"[`*~>]", " ", text).split())


def lines(body):
    heading = ""
    is_heading = False
    for token in parser.parse(re.sub(r"<!--[\s\S]*?-->", "", (body or "")[:32000])):
        if token.type == "heading_open":
            is_heading = True
        elif token.type == "heading_close":
            is_heading = False
        elif token.type in ("fence", "code_block"):
            yield heading, "Code example in full issue.", True
        elif token.type == "inline":
            value = "".join(
                " " if x.type in ("softbreak", "hardbreak") else x.content
                for x in token.children or []
                if x.type in ("softbreak", "hardbreak", "text", "code_inline")
            )
            value = " ".join(value.split())
            if is_heading:
                heading = value.lower().strip(" :#")
                if heading in summary or heading in {
                    "steps",
                    "acceptance criteria",
                    "expected behavior",
                    "reproduction",
                    "requirements",
                    "checklist",
                }:
                    continue
            if re.search(r"\w", value) and not boilerplate.match(value):
                yield heading, value, False


def preview(body):
    parts = list(lines(body))
    main = [text for h, text, _ in parts if h in summary]
    text = " ".join(main or [t for _, t, _ in parts])
    if len(text) <= 240:
        return text
    short = text[:239]
    boundary = max(short.rfind(". ") + 1, short.rfind("! ") + 1, short.rfind("? ") + 1)
    if boundary < 180:
        boundary = short.rfind(" ")
    return (short[:boundary] if boundary > 160 else short).rstrip() + "…"


def technology_text(body):
    return " ".join(
        t
        for h, t, code in lines(body)
        if not code
        and not re.search(r"install|setup|history|example|environment|related|context", h)
        and not re.match(r"(?i)^(?:example|for example|previously|install |historically)", t)
    )


def fields(raw):
    description, truncated = excerpt(raw["body"])
    return dict(
        description=description,
        truncated=truncated,
        preview=preview(raw["body"]),
        descriptionVersion=VERSION,
    )
