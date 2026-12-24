import hashlib
import json
import os
import random
import time
from pathlib import Path
from urllib.parse import urlsplit, urljoin

import requests
from .storage import read, write, settings

API = "https://api.github.com"


class Failure(Exception):
    pass


class Client:
    def __init__(self, budget=None):
        self.session = requests.Session()
        self.session.headers.update(
            {
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "SWoC-Radar",
            }
        )
        if token := os.getenv("GITHUB_TOKEN"):
            self.session.headers["Authorization"] = f"Bearer {token}"
        self.pulls = {}
        self.count = 0
        self.remaining = None
        self.budget = settings["requests"] if budget is None else budget
        self.deadline = time.monotonic() + settings["seconds"]

    def get(self, url, kind=dict, redirects=3):
        if url.startswith("/"):
            url = API + url
        if url in self.pulls and kind is dict:
            return self.pulls[url]
        parsed = urlsplit(url)
        if (
            parsed.scheme != "https"
            or parsed.netloc != "api.github.com"
            or not parsed.path.startswith(("/repos/", "/repositories/"))
        ):
            raise Failure("unsafe URL")
        cache = Path("state/cache") / hashlib.sha256(url.encode()).hexdigest()
        try:
            saved = read(cache, {})
            if not isinstance(saved, dict) or not isinstance(saved.get("data"), kind):
                saved = {}
        except ValueError:
            saved = {}
        headers = {"If-None-Match": saved["tag"]} if saved.get("tag") else {}
        for attempt in range(3):
            if (
                self.count >= self.budget
                or time.monotonic() >= self.deadline
                or (self.remaining is not None and self.remaining <= settings["reserve"])
            ):
                raise Failure("budget")
            self.count += 1
            delay = 2**attempt + random.random()
            try:
                r = self.session.get(url, headers=headers, allow_redirects=False, timeout=(5, 20))
                code = r.status_code
                if "X-RateLimit-Remaining" in r.headers:
                    self.remaining = int(r.headers["X-RateLimit-Remaining"])
                if code == 304 and saved:
                    if "/pulls/" in parsed.path and kind is dict:
                        self.pulls[url] = (saved["data"], saved.get("next"))
                    return saved["data"], saved.get("next")
                if code in (301, 302, 307, 308) and redirects:
                    return self.get(urljoin(url, r.headers["Location"]), kind, redirects - 1)
                if code == 200:
                    data = r.json()
                    if not isinstance(data, kind):
                        raise Failure("invalid response")
                    nxt = r.links.get("next", {}).get("url")
                    if tag := r.headers.get("ETag"):
                        write(cache, dict(tag=tag, data=data, next=nxt))
                    if "/pulls/" in parsed.path and kind is dict:
                        self.pulls[url] = (data, nxt)
                    return data, nxt
                if code == 401:
                    self.budget = 0
                if code == 429 or (
                    code == 403 and ("Retry-After" in r.headers or "secondary" in r.text.lower())
                ):
                    delay = max(delay, int(r.headers.get("Retry-After", 60)) * 2**attempt)
                    if attempt == 2 or time.monotonic() + delay >= self.deadline:
                        self.budget = 0
                        raise Failure("rate limited")
                elif code < 500 or self.remaining == 0:
                    raise Failure(f"HTTP {code}")
            except (requests.Timeout, requests.ConnectionError):
                pass
            except (ValueError, requests.RequestException) as exc:
                raise Failure("invalid response") from exc
            if attempt < 2 and time.monotonic() + delay < self.deadline:
                time.sleep(delay)
        raise Failure("retry limit")

    def pages(self, path, **query):
        url = requests.Request("GET", API + path, params=dict(per_page=100, **query)).prepare().url
        rows = []
        for _ in range(settings["pages"]):
            page, url = self.get(url, list)
            rows.extend(page)
            if not url:
                return rows
        raise Failure("incomplete pagination")


def log(**fields):
    print(json.dumps(fields, sort_keys=True), flush=True)
