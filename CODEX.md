# Working on SWoC Radar
This independent Season 7 tool helps a contributor select an issue and verify the evidence on GitHub. Optimize for that path on phones and desktops.

## Boundaries
Keep development local. No publication, remote writes, messages, claims, telemetry or form submissions without new user instructions. Use only public, read-only discovery. Keep tokens out of Vite, logs and snapshots. Do not commit state, .env or generated data. Never seed production with fixtures. Do not scrape around access controls.

## Change map
- Start with collector/main.py for scheduling and reconciliation. GitHub requests belong in github_client.py. Preserve a checkpoint on any page failure. Only explicit closed records confirm closure.
- Registry IDs survive renames. Keep known projects on import failure. Manual URLs live in config/repositories.json.
- Evidence rules live in collector/analysis.py. An incomplete or stale negative check cannot yield likely available. Preserve positive assignment evidence and distinguish PR mentions from closing intent.
- Change Python snapshot fields and the Zod contract together. Bump the schema for incompatible changes. Fixtures belong in tests only.
- Personal data and ranking stay in the browser. Check keyboard navigation, narrow layout, empty states, expired evidence and corrupted storage when changing UI.
- Use the README commands from repository root. Exercise the demo and a clean production build separately. CI is credential-free. Review generated screenshots for fixture disclosure and privacy.
- Record test counts and failures honestly. Distinguish mocked checks from live integrations. Keep the plan checklist and STATUS.md current.

## Quick verification
Run python -m pytest, ruff check collector tests/python, npm run check, npm test and npm run build:demo. Run npm run e2e after installing Chromium. For a production smoke build set PAGES_BASE to match the Vite --base argument. Never enable deployment while testing locally. The generated dist-local/SWoC-Radar.html file is a frozen preview, not source. Rebuild it with npm run offline.
