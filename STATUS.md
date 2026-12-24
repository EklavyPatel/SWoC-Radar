# SWoC Radar handoff

Updated 24 December 2026. Source and submission materials prepared for the user-created EklavyPatel/SWoC-Radar repository. The public site is https://eklavypatel.github.io/SWoC-Radar/ and the approved Pages source branch is gh-pages. The initial deployment served the sample. The first Actions collection persisted 4,596 issues. Direct main deployment was rejected by environment protection. Refresh now publishes through gh-pages. No contribution actions or challenge submission occurred.

## Start here
- After collection and npm run offline, open dist-local/SWoC-Radar.html directly to inspect a frozen real-data sample. The browser downgrades expired checks. Use npm run offline to regenerate the file after a successful collection.
- Use npm run demo for the separately labeled fixture journey. Run npm run dev for public/data. See README.md for installation and collection.
- Read CODEX.md for editing conventions and IMPLEMENTATION_PLAN.md for progress. Workflow deployment is gated. Running the remote refresh workflow would write only the dedicated data branch even with Pages disabled.

## Verified locally

| Check | Result |
| --- | --- |
| Directory | Public PROJECTS array and rendered cards both yielded 177 entries. Dated text capture has 177 distinct links. |
| Live sample | Three participating repositories indexed. 28 open issues after excluding 21 pull request entries. Five complete evidence checks, 23 pending. 28 GitHub GETs including metadata probes, 30 remaining at last response. |
| Python | 91 pytest tests passed. Ruff lint and format clean. Python 3.14 in local temporary environment with cached packages. Actions targets 3.12. |
| Frontend | Strict TypeScript and Prettier checks passed. Eight Vitest tests passed. A 5,000-item generated fixture took 138 ms for parsing, scoring and sorting in the final local run. No Lighthouse measurement. |
| Builds | Root production, /swoc-radar/ production, isolated demo and offline copy built. No demo repository marker in production JS. |
| Browser | Playwright browser connector ran the journey against locally intercepted built assets at 320, 375, 390, 768, 1024 and 1440 pixels. No horizontal overflow or console errors observed. Saved issue and private note survived reload. Outgoing fixture URL was intercepted. Production subpath smoke loaded real data. Six fixture screenshots in submission/screenshots. |

## Limits and next checks

- DNS, socket and Chrome process restrictions prevented a direct shell live run and native Playwright CLI execution. Browser API reads provided projected public fields to the Python collection and analysis code for the local sample. Some issue bodies were shortened. The sample did not exercise the final individual recheck and guide calls live. It is not a full registry sweep. The CLI discovered all seven browser tests. Rerun CI on a connected machine.
- The npm CLI installed locked app packages from cached archives with install scripts disabled. ESLint and its parser were unavailable in that cache. The first remote CI run passed, including the pinned lint command and Playwright tests.
- Highest priority is a connected collector run with a public-read token, then a second incremental run to verify rate limits, actual metadata changes, guide discovery and historical transitions. Monitor per-project failures and incomplete PR checks. Future work includes broader English and multilingual signal coverage.
