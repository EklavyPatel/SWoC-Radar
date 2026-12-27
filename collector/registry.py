import json
import re
from html.parser import HTMLParser
from urllib.robotparser import RobotFileParser
import requests
from .github_client import Failure, log
from .storage import age, settings, read

DIRECTORY = "https://www.swoc.in/projects"


def normalize(url):
    match = re.fullmatch(r"https://github\.com/([\w-]+)/([\w.-]+)/?", url.strip(), re.I | re.ASCII)
    if not match or match[2].removesuffix(".git") in ("", ".", ".."):
        raise ValueError("invalid GitHub repository URL")
    return match[1] + "/" + match[2].removesuffix(".git")


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a" and "repo" in a.get("class", "").split() and a.get("href"):
            try:
                name = normalize(a["href"])
            except ValueError:
                return
            self.links[name.lower()] = dict(
                project=a.get("data-project", name.split("/")[1]),
                stack=a.get("data-stack", "").split(",") if a.get("data-stack") else [],
                official=DIRECTORY,
                source="directory",
            )


def structured(html):
    match = re.search(r"\bPROJECTS\s*=\s*(?:/\*__PROJECTS__\*/\s*)?(?=\[)", html)
    result = {}
    if match:
        projects, _ = json.JSONDecoder().raw_decode(html, match.end())
        for p in projects:
            name = normalize(f"https://github.com/{p['owner']}/{p['repo']}")
            result[name.lower()] = dict(
                project=p["projectName"], stack=p["techStack"], source="directory", official=DIRECTORY
            )
    return result


def directory(render):
    robot = RobotFileParser()
    headers = {"User-Agent": "SWoC-Radar"}
    r = requests.get(
        "https://www.swoc.in/robots.txt", headers=headers, timeout=12, allow_redirects=False
    )
    if r.status_code != 404:
        if r.status_code != 200:
            raise Failure("robots unavailable")
        robot.parse(r.text.splitlines())
        if not robot.can_fetch("SWoC-Radar", DIRECTORY):
            raise Failure("directory restricted")
    page = requests.get(DIRECTORY, headers=headers, timeout=15, allow_redirects=False)
    if page.status_code != 200:
        raise Failure("directory unavailable")
    links = Links()
    try:
        links.links = structured(page.text)
    except (ValueError, KeyError, TypeError):
        pass
    if not links.links:
        links.feed(page.text)
    if not links.links and render:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            tab = browser.new_page(user_agent="SWoC-Radar")
            tab.goto(DIRECTORY)
            tab.wait_for_selector("article.card a.repo", timeout=15000)
            tab.wait_for_timeout(2000)
            cards = tab.locator("article.card").evaluate_all("""els => els.map(el=>({
                url:el.querySelector("a.repo")?.href,
                project:el.querySelector("h3")?.innerText,
                stack:Array.from(el.querySelectorAll(".tech button")).map(b=>b.innerText)
            }))""")
            for card in cards:
                try:
                    name = normalize(card.pop("url") or "")
                except ValueError:
                    continue
                links.links[name.lower()] = dict(**card, source="directory", official=DIRECTORY)
            browser.close()
    if not links.links:
        raise Failure("no public repository links")
    return links.links


def registry(client, state, at, args):
    old = state.get("repos", [])
    incremental = (
        old
        and not args.urls
        and not args.manual
        and not args.refresh
        and age(state.get("registryAt"), at) < 1
    )
    sources = {}
    state["warning"] = ""
    transient = False
    if not args.manual:
        try:
            sources = directory(args.render)
        except Exception as e:
            state["warning"] = (
                f"Directory import failed ({type(e).__name__}). Using retained or manual projects."
            )
            incremental = bool(old)
    if not incremental:
        state["unavailable"] = []
    urls = read("config/repositories.json")
    if args.urls:
        urls += args.urls.read_text().splitlines()
    for url in urls:
        if url.strip():
            sources.setdefault(normalize(url).lower(), dict(source="manual"))
    if not state["warning"]:
        state["discovered"] = len(sources)
    # Keep directory aliases separately from GitHub's canonical names. Only
    # a full daily reconciliation can remove a repository or advance registryAt.
    known = set(state.get("registryNames", [])) if incremental else set()
    result = {p["id"]: p for p in old} if incremental else {}
    if incremental:
        known.update(p["full"].lower() for p in old)
        known.update(state.get("unavailable", []))
    for name, meta in sources.items():
        if name in known:
            continue
        try:
            repo, _ = client.get("/repos/" + name)
            if repo["private"]:
                continue
            full = normalize("https://github.com/" + repo["full_name"])
            owner, short = full.split("/")
            retained = next((p for p in old if p["full"] == full and p["id"] == repo["id"]), {})
            result[repo["id"]] = dict(
                **{k: retained[k] for k in ("guide", "guideChecked", "contribution") if k in retained},
                id=repo["id"],
                owner=owner,
                branch=repo.get("default_branch"),
                pushed=repo.get("pushed_at"),
                name=short,
                full=full,
                url="https://github.com/" + full,
                project=meta.get("project", short),
                official=meta.get("official"),
                description=(repo.get("description") or "")[:350],
                stack=meta.get("stack", []),
                language=repo.get("language") or "",
                source=meta["source"],
                season=settings["season"],
                verified=at,
                inactiveReason=(
                    "Archived"
                    if repo["archived"]
                    else "Disabled"
                    if repo["disabled"]
                    else "Issues disabled"
                    if not repo["has_issues"]
                    else ""
                ),
                active=repo["has_issues"] and not repo["archived"] and not repo["disabled"],
            )
        except (Failure, ValueError, KeyError, TypeError) as e:
            log(repository=name, error=str(e) if isinstance(e, Failure) else type(e).__name__)
            if isinstance(e, Failure) and str(e) == "HTTP 404":
                state.setdefault("unavailable", []).append(name)
            else:
                transient = True
                state["warning"] = (
                    "Project verification was interrupted. Previous records remain until the next retry."
                )
            for p in old:
                if p["full"].lower() == name:
                    result.setdefault(p["id"], p)
    if not result or len(result) < len(old) * (1 - settings["maxReduction"]):
        state["warning"] = "Registry refresh rejected an empty or unexpectedly reduced list."
        return old
    if not transient and not state["warning"]:
        state["registryNames"] = sorted(known.union(sources))
        if not incremental:
            state["registryAt"] = at
    return list(result.values())
