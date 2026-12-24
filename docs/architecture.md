# Architecture and data contract

The [Season 7 page](https://www.swoc.in/projects) returned a public HTML document containing an inline PROJECTS array on 24 December 2026. A text-only reader showed zero results before rendering. Playwright confirmed 177 project cards at that time. The importer reads robots directives, extracts the array with a JSON decoder without evaluating scripts, then considers repository anchors and optional browser rendering. No private endpoint or login is needed. The dated text file is a capture of public links, not a permanent list of eligible projects.

Each GitHub repository lookup validates public visibility and obtains its immutable ID. Redirects stay on the API host. Forks are allowed. Inactive projects are excluded from issue scans. A failed directory read retains previous records and allows manual additions. The default reduction guard rejects a drop of more than one quarter. Check coverage warnings after a run.

## Collection sequence

1. Refresh registry metadata daily. An individual GitHub 404 appears in coverage.unavailable and is retried on the next registry cycle. It does not force a full registry reload on every scan. Rotate the starting project on successive runs.
2. Reconcile open issues every five days. Between full scans query all states since the previous successful scan minus five minutes. Follow Link headers at 100 items per page. A failed page invalidates the whole repository scan. Preserve previous records with stale flags and the old checkpoint. Omission on a full scan means missing. Only an explicit closed response confirms closure.
3. Reuse complete evidence for unchanged issues for up to 24 hours. Prioritize unassigned candidates, program and beginner labels, assignment removals, prior availability and activity. Take one per repository each round. Use the completed inventory for first checks. Recheck individual issues on evidence renewal. Reuse paginated timeline comments only when required fields and unique IDs account for the full comment count. Fall back to paginated comments for missing fields or counts. Ambiguity prevents a green badge. Community guide lookups use spare capacity.
4. Validate identifiers, write a versioned snapshot, read it back, atomically replace collector state, then switch the public manifest. A failed write before switching leaves the last manifest readable. If all active scans fail the run fails. The next run can resume from the last completed state.
5. The browser revalidates the manifest, loads only its named snapshot, checks the Zod schema and ID relationships, and downgrades expired evidence. Personalization never calls GitHub.

## Storage

Version 1 uses public/data/manifest.json with version and id. The id selects snapshots/<id>.json containing at, hours, repos, issues, closed and coverage. UTC timestamps use ISO 8601. Issue IDs key bookmarks, local changes and tracker entries. Closed history lasts 60 days. Each issue contains an excerpt, public reference links and evidence categories. Comment text is omitted. The browser keeps the latest loaded status map and compares against the previous visit within the session.

state/current.json contains the sanitized registry, open records, compact transitions, rotation cursor and checkpoints. state/cache is local only and can contain sensitive raw API data. Prune cache files after seven days. Only current.json belongs in automation storage. Local retention defaults to three snapshots. Fresh CI runners upload just the current snapshot. Git history and artifact retention are separate. The dedicated branch uses a single root commit per refresh with a lease to avoid overwriting concurrent changes. Hosting providers can retain unreachable objects.
