# Working on SWoC Radar
This independent Season 7 tool helps a contributor select an issue and verify the evidence on GitHub. Optimize for that path on phones and desktops.

## Boundaries
This is Eklavy Patel’s personal Codex Onboarding Challenge submission. Preserve the copyright notice and third-party notices. Do not add a project license without explicit approval.

Keep development local. No publication, remote writes, messages, claims, telemetry or form submissions without new user instructions. Use only public, read-only discovery. Keep tokens out of Vite, logs and snapshots. Do not commit state, .env or generated data. Never seed production with fixtures. Do not scrape around access controls.

## Change map
- Start with collector/main.py for scheduling and reconciliation. GitHub requests belong in github_client.py. Preserve a checkpoint on any page failure. Only explicit closed records confirm closure.
- Registry IDs survive renames. Keep known projects on import failure. Manual URLs live in config/repositories.json.
- Evidence rules live in collector/analysis.py. An incomplete or stale negative check cannot yield likely available. Preserve positive assignment evidence and distinguish PR mentions from closing intent.
- Change Python snapshot fields and the Zod contract together. Bump the schema for incompatible changes. Fixtures belong in tests only.
- Personal data and ranking stay in the browser. Check keyboard navigation, narrow layout, empty states, expired evidence and corrupted storage when changing UI.
- Use the README commands from repository root. Exercise the demo and a clean production build separately. CI is credential-free. Review generated screenshots for fixture disclosure and privacy.
- Record test counts and failures honestly. Distinguish mocked checks from live integrations. Keep the plan checklist and STATUS.md current.

## Live workspace

- Production runs at https://eklavypatel.github.io/SWoC-Radar/. A main push touching collector, config or app paths can trigger publication. Keep generated state on radar-data and published assets on gh-pages. Confirm the run event in Evidence coverage when diagnosing a scheduled refresh.
- src/Radar.tsx owns the skyline, project ranking and coverage. src/Filters.tsx owns the filters. Keep the feed usable at 320px, collapse both side tools on tablets and verify the three-column view at 1440px. Keep keyboard focus visible and respect reduced motion.
- Keep the score formula in docs/scoring.md aligned with src/score.ts. Update ruleVersion in collector/main.py when cached classifications need migration. Review coverage.unavailable separately from coverage.failed.

## Discovery tools

Use src/discovery.ts for shared filters, matching, unassignment eligibility and daily picks. Keep query serialization restricted to filters. src/Tools.tsx owns the toolbar, command palette, alerts, saved search inbox and comparison table. Preserve existing local profiles when migrating storage. The optional coverage.stars field comes from a budgeted public API read in collector/main.py. No browser token or background notification worker is used.

## Quick verification
Run python -m pytest, ruff check collector tests/python, npm run check, npm test and npm run build:demo. Run npm run e2e after installing Chromium. For a production smoke build set PAGES_BASE to match the Vite --base argument. Never enable deployment while testing locally. The generated dist-local/SWoC-Radar.html file is a frozen preview, not source. Rebuild it with npm run offline.
