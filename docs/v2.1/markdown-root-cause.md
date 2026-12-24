# Lost identifiers in legacy summaries

The V1 inventory builder called `clean(r.body)` before serializing the description. That discussion filter intentionally removes inline code, fenced examples and quoted claims. The resulting prose was the only issue description carried into state. Rendering that string cannot recover the removed identifiers. V2 preserved Markdown on new inventory records, but incremental scans carried unchanged V1 rows forward. Its card formatter removed formatting characters too. The JSON validator and Markdown drawer could only display what remained.

At the 12:11 UTC audit, 4,473 of 4,623 rows lacked the V2 truncation marker. This identifies legacy rows, not a count of damaged sentences. None had format 3. The workflow persists sanitized state rather than the raw response cache. Historical HTTP responses could not be inspected. The local 28-row state had no recoverable originals on disk.

## Verification on December 24, 2026

Public REST issue IDs and update timestamps matched the published rows. Local Playwright runs used the same seven-record subset before and after processing those verified bodies. The following identifiers were absent from all seven old card previews and present in all seven new previews and drawers. The old drawer also contained the path for #882 elsewhere. These are text-content checks. Cards still clamp to two lines.

| Public issue | Recovered text |
|---|---|
| [smart-attendance #562](https://github.com/nem-web/smart-attendance/issues/562) | `.github/workflows/ci.yml`, `npm run build` |
| [#561](https://github.com/nem-web/smart-attendance/issues/561) | `AddSlotRequest` |
| [#554](https://github.com/nem-web/smart-attendance/issues/554) | `frontend/src/api/axiosClient.js` |
| [LeadOrbit #882](https://github.com/Kuldeeep18/LeadOrbit/issues/882) | `backend/users/views.py` |
| [CollabSpace #20](https://github.com/piyusshhjangid/CollabSpace/issues/20) | `writeAuditLog` |
| [#29](https://github.com/piyusshhjangid/CollabSpace/issues/29) | `server/src/middleware/rateLimit.ts` |
| [repoherd #31](https://github.com/Viranshul-P/repoherd/issues/31) | `repoherd review 123` |

## Recovery

Run `python -m collector.main --dry-run-migration` to inspect local state without writing. Format 3 adds a 240-character plain preview, preserves up to 650 characters of Markdown, and records truncation and technology sources. Markdown-it tokens separate task text from examples. Search indexes the preview and excerpt. The existing lazy Marked renderer uses React elements, a link scheme check and no remote image loads. Live checks can retrieve more text. Quoted claims remain excluded.

The collector accepts cached originals only with matching ID, title, URL and update time and a valid body. A missing body key is different from a null body. Cached 304 data goes through the same processing. Up to ten projects per cycle can advance normal full reconciliation with spare capacity. Scores favor dense backlogs, available, beginner and program-labelled work. Natural updates and five-day reconciliation cover the rest. No view tracking. Existing matching evidence remains valid until expiry. Track `descriptionsPending` through zero and verify representative cards after publication. V1/V2 snapshots remain readable.
