# V2.1 local regression review

Public baseline `7352675e59a06f1abb06b974c3c0d9417f13ad9f`. The mounted .git is empty and read-only. Temporary local Git metadata under /tmp/swoc21/repo uses branch fix/swoc-radar-v2.1 and reconstructed commit 82e678b32537172c11bb6011a86594acf3f7504b with identical source tree. Do not publish its artificial history. Original notes and submission materials were left in place.

| Check | V2 | V2.1 |
|---|---|---|
| pytest | 133 | 180 passed |
| Vitest | 55 in 11 files | 67 in 12 files |
| TypeScript / production build | pass | pass |
| Main JS, kB | 486.70 | 496.22 |
| Main gzip, kB | 155.07 | 158.02 |
| Ruff and formatting | pass | pass |
| Local ESLint | parser unavailable | same |
| Native Playwright | Chromium build unavailable | same |

V2 frontend counts use the preceding local release run. V2.1 ran with one Vitest worker after two timeout failures under concurrent load. Test timeouts were preserved. The browser fixture and full Pages production builds are separate. Python 3.14 used local Markdown-it 3.0.0 and mdurl 0.1.2 via PYTHONPATH. A clean online install of requirements.txt remains to be checked. Native E2E stopped at browser startup, before any assertion, because Chromium revision 1248 was absent. The connected Playwright browser executed local artifacts through intercepted files. No remote writes. The direct profile check used public GETs only.

## Browser review

- The original six-width walkthrough verified filters, evidence, saved issue and tracker persistence, notes and the intercepted GitHub URL. Additional checks exercised saved searches, sharing and reload, comparison, alerts, command palette, daily picks, keyboard navigation, empty states and themes.
- The V2 scenarios at 390 and 1440 exercised old storage, theme, notes, back and forward, Preferences, profile confirmation, saved searches, live assignment and failure handling. The intentional 429 response produced the expected browser network message. No other console errors observed in those runs.
- New widths were 320×568, 360×800, 375×812, 390×844, 412×915, 768×1024 and 1440×900. Checks include keyboard entry, direct actions, precise Python and pandas fixture evidence, detailed language sampling, persistence, technical search, code blocks, incomplete verification and no horizontal overflow. The desktop journey also tests strict eligibility filtering. The fixture returns two matches. It is independent of the published data benchmark.
- Local production smoke checks used /SWoC-Radar/ with the existing local snapshot and hash navigation. The browser harness scoped the Preferences locator to the dialog because both the homepage and Preferences now offer the same command.
- Visuals in .playwright-mcp/v21/ are local review artifacts. home, first, profile, demo and w-prefixed images use demonstration data. before-562, after-562 and drawer captures use only the seven reviewed public records. The header retains the original scene, places actions under the heading and leaves the first issue visible on a 1440×900 desktop. On 320px both controls and the search and filter row fit above the fold. The first issue is lower on small phones.

## Performance

Same serial Vitest run, synthetic fixtures. Times in milliseconds are point observations. Ranking includes row creation, sorting and diversification. Parsing is separate. Sizes are serialized fixture character counts.

| Issues | Size | V2 rank / search / filter | V2.1 rank / search / filter |
|---|---:|---|---|
| 5k | 4,382,577 | 152 / 9 / 16 | 204 / 3 / 6 |
| 10k | 8,770,176 | 219 / 10 / 23 | 368 / 5 / 16 |
| 25k | 21,994,873 | 372 / 16 / 32 | 713 / 17 / 32 |

Scope parsing, provenance and additional gates cost CPU on cold ranking. The 25k increase of 341ms is material. Scope is cached per issue and indexing and ranking remain memoized independently from search. Consider profiling a worker on slower devices before larger deployments. The fixture uses one migrated description alongside older records, so it understates a complete future snapshot. The retained local production JSON was 48,780 bytes for 28 issues. The full post-migration download size remains unknown.

Playwright navigation to first article in the intercepted synthetic build took 3072 / 2480 / 16861ms for V2 and 2272 / 1943 / 3519ms for V2.1 at 5k / 10k / 25k. One V2.1 run under concurrent load hit a 20-second timeout. The isolated retry used a 50-second diagnostic wait. Search and filter interactions in the successful V2.1 run took 123 / 256, 139 / 217 and 225 / 243ms. These include automation and rendering overhead. Host load varied substantially. Do not infer a speedup. No Lighthouse or hosted performance claim.

## Files and compatibility

- Collector changes cover analysis, content, main, migration, responses and technology. Configuration changes cover labels, skills, recommendation21, settings and Python pins.
- Client changes cover App, Filters, FirstIssue, ProfileReview, Responses, controls, data, discovery, features, fit, guided, issue, live, score, style and verify.
- Checks cover scripts/benchmark21.ts, tests/e2e/{radar.spec,v21}.ts, tests/fixtures/demo.ts, frontend app, bench, profile and quality21 tests and Python collector and content tests. Documentation covers README, STATUS and docs/v2.1.
- Snapshot envelope remains version 1. New fields are optional. No storage key changes, automatic clearing, credential collection, raw comments, telemetry or workflow modifications. Private notes never enter the collector. The seven public bodies and local benchmark subset are excluded from the source patch.
