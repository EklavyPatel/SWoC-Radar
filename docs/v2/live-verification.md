# Checking a single issue

Open the drawer and choose **Check availability now**. The browser checks canonical project, issue number, immutable ID and public URL. It reads current status, labels, assignments, comments and timeline. It follows qualifying PR references through validated GitHub API paths. Nine requests maximum per check, up to three 100-entry pages per list. A full last page is treated conservatively. No automatic checking or writes.

src/github.ts queues public HTTPS GETs, omits credentials and referrers, rejects redirects, caps responses at 3 MB and times out after 12 seconds. It limits the current instance to 32 calls per hour with a five-request upstream reserve and respects rate headers. Retry later on errors. Profile responses and completed checks can be reused for five minutes. There is no monitoring loop.

config/availability-v1.json shares English patterns, team associations, closing keywords and evidence vocabulary. tests/fixtures/parity.json exercises both implementations. Snapshot and verification are separate. Read failures preserve previous evidence. Partial discussion or PR checks cannot establish availability. On drawer close, the tab applies the observation locally. Confirmed closures stay out of discovery while saved entries and personal notes remain. Reload returns to the static snapshot. Recheck GitHub before starting.

Both languages also run tests/fixtures/availability.json for status priority, assignment, blocking, merged PR ambiguity, incomplete checks and release. A cross-reference without a consistent issue or pull identity prevents a complete negative check.
