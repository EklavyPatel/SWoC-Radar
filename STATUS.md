# SWoC Radar handoff

Updated 24 December 2026. [Production](https://eklavypatel.github.io/SWoC-Radar/) runs on GitHub Pages. The user approved publication of the site and source in EklavyPatel/SWoC-Radar. No issues were claimed, comments sent or challenge forms submitted.

## Discovery tools

- [Refresh](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51549099594) scanned 175 active repositories, used 1,450 requests and published 4,614 issues, including 3,513 complete checks and 1,101 pending. [Deployment](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51550856788) verified at six widths. The site displayed one star, ten daily picks, three comparison columns and working keyboard focus. A saved Python search survived reload and its shared URL restored the filters on a 375px phone viewport.

- Saved searches compare current matches with locally acknowledged IDs. The bell uses public unassignment timestamps and a browser-local read cutoff. Both update when the site loads a snapshot.
- Daily picks use the snapshot day, local preferences and fresh evidence. Compare up to three cards within a tab. Ctrl+K or ⌘K opens the command palette. Share links carry validated filters only.
- CI includes a phone journey for search persistence, deep links, alerts, picks and comparison. Manual browser checks also covered blocked clipboard access and an invalid query.

## Production checks

- The project is a personal Season 7 Codex Onboarding Challenge submission. The owner requested removal of the project license from the current version. Earlier commits remain unchanged.
- [The Star link release](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51544572135) passed CI and deployed. The top bar links directly to the repository on GitHub. Verified at 320, 390 and 1440 pixels.

- The official directory yielded 177 links. GitHub verified 176 repositories, including one inactive project. All 175 active projects were scanned. GitHub returned 404 for jgourav8900-droid/INCLUAI. Radar lists the unavailable entry separately and retries at the next daily registry refresh.
- Complete issue evidence checks grew from 222 to [768](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51536510810) and then [1,349](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51538539971) across incremental refreshes. The latter indexed 4,596 issues and used 1,450 requests. See [live screenshots](submission/screenshots/live) for the updated layout. Separate fixture screenshots in the parent directory document the earlier prototype.
- Checked six public threads against the deployed 07:43 UTC snapshot. Morphora #70, HackRadar #294 and mimir-nest #34 showed interest. LabStash #8 had bot replies. One-File-Tools #927 and Trajectory-IR #666 had technical discussion without detected claims. No likely available record had incomplete evidence, a stale flag, a lock or an assignee in this snapshot.
- The [next production refresh](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51539014044) passed smoke testing and [Pages deployment](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51541379412). The live site served 4,598 issues with 2,081 complete evidence checks, 2,517 pending and 873 likely available. It used 1,450 requests. This run was triggered by a push.
- Raw comments, API caches and browser notes stay out of published state. The radar-data branch stores sanitized incremental state. The gh-pages branch receives the tested site. See [deployment](docs/deployment.md).

## Verification

| Check | Result |
| --- | --- |
| [CI](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51549099637) | 102 pytest, 16 Vitest and 8 browser tests passed. Ruff, ESLint, strict TypeScript and production and demo builds passed. |
| Performance | The 5,000-issue fixture took 95 ms for validation and ranking in that CI run. This excludes downloads and browser rendering. |
| Browser | Chromium checked 320, 375, 390, 768, 1024 and 1440 px on the deployed site. No horizontal overflow, failing responses or console errors observed. Tested Python and pandas preferences, evidence, saving and project navigation. |
| Recovery | Local browser tests covered an invalid manifest, loading, denied storage, empty results, keyboard focus, reduced motion and a reload with a saved issue and private tracker note. |
| Environment | Shell DNS and browser launches were restricted. The connected browser exercised local built assets and production. GitHub Actions ran the full connected collector and native Playwright suite. |

## Next maintainer

Read [CODEX.md](CODEX.md) and [the plan](IMPLEMENTATION_PLAN.md). Run npm run demo for isolated fixtures and npm run dev after local collection for real data. The offline build is a frozen copy and needs regeneration after changes. Monitor the unavailable directory link and evidence expiration over successive cycles. Keep incomplete results uncertain. English language heuristics can miss unusual wording and work outside public discussions.
