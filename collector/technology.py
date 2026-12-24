"""Compact provenance. Project technologies remain separate on the repository."""

import re
from .analysis import skills
from .content import technology_text

signatures = {
    "Python": r"\b[\w-]+\.py\b|\b(?:python3?|pytest|pip3?|django|flask|fastapi|traceback)\b",
    "pandas": r"\b(?:pandas\b|pd\.(?:read_csv|dataframe|series|concat|merge|read_excel)\b)",
    "NumPy": r"\b(?:numpy|ndarray)\b|\bnp\.(?:array|arange|zeros|ones|asarray)\b",
    "TypeScript": r"\b[\w-]+\.tsx?\b|\btsconfig\.json\b",
    "JavaScript": r"\b(?!node\.js\b|next\.js\b|react\.js\b|vue\.js\b)[\w-]+\.jsx?\b|\b(?:document\.querySelector|addEventListener)\b",
    "React": r"\b(?:jsx|reactjs|react\.js|useState|useEffect|useMemo|useReducer|useCallback)\b|\b[\w-]+\.[jt]sx\b",
    "Java": r"\b[\w-]+\.java\b|\bspring boot\b",
    "CSS": r"\b[\w-]+\.css\b",
}
compiled = {k: re.compile(v, re.I) for k, v in signatures.items()}


def evidence(title, body, labels):
    result = {s: "label" for s in skills(" ".join(labels))}
    for source, text in (("title", title), ("task", technology_text(body))):
        for skill in skills(text):
            if skill == "Machine Learning" and not re.search(
                r"(?i)\b(machine learning|ml(?!-dsa))\b", text
            ):
                continue
            if skill == "React" and not re.search(
                r"\bReact\b|(?i:\breact(?:js|\.js| component| hook| app))", text
            ):
                continue
            if skill == "C" and not re.search(r"\bC(?![+#])\b", text):
                continue
            result.setdefault(skill, source)
        for skill, pattern in compiled.items():
            if pattern.search(text):
                result.setdefault(skill, "technical identifier")
    return result
