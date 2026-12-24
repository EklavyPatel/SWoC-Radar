"""Display and index text must not pass through the claim parser."""

import re


def excerpt(body):
    source = re.sub(r"<!--[\s\S]*?(?:-->|$)", "", body or "")
    source = re.sub(r"!\[[^\n\]]*\]\([^\n)]*\)", "", source).strip()
    return source[:650], len(source) > 650


def searchable(text):
    return " ".join(re.sub(r"[`*~>]", " ", text).split())
