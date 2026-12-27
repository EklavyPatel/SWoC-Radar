# SWoC Radar

**Find your next contribution.** Discover issues, explore SWoC projects or bring your own idea.

[Find issues](https://eklavypatel.github.io/SWoC-Radar/#/) · [Explore projects](https://eklavypatel.github.io/SWoC-Radar/#/projects) · [Open to ideas](https://eklavypatel.github.io/SWoC-Radar/#/projects?view=ideas)

SWoC Radar is an independent community tool built for the Social Winter of Code Season 7 Codex Onboarding Challenge. You can compare public GitHub evidence, find projects that match your skills and prepare a proposal without signing in.

![SWoC Radar with issue discovery, project exploration and the project radar](docs/v3/screenshots/after-home-1440.png)

## Three ways to contribute

| Start here | What to do |
| --- | --- |
| Find my first issue | Choose skills, experience and available time. Inspect the shortlist and verify the issue on GitHub before asking for assignment. |
| [Recommended for you](https://eklavypatel.github.io/SWoC-Radar/#/projects?view=skills) | Save your skills or review suggestions from a public GitHub profile. Combine technology, language, activity and contribution filters. |
| [Bring your own idea](https://eklavypatel.github.io/SWoC-Radar/#/projects?view=ideas) | Open a project, read the dated evidence and check for duplicates. Select **Prepare my idea** to draft Markdown. Copy the draft before closing the drawer. |

## Project discovery in V3

Projects remain visible with zero indexed issues. [Few indexed issues](https://eklavypatel.github.io/SWoC-Radar/#/projects?view=few) shows scanned projects with up to three. **Worth exploring** rotates a small selection daily. Project recommendations prioritize skill compatibility independently of issue ranking.

![Projects with explicit invitations to propose ideas](docs/v3/screenshots/after-ideas-1440.png)

| Badge | Next step |
| --- | --- |
| Ideas welcome | Follow the public instructions and use the requested template or destination. |
| Discuss first | Ask the maintainers before filing an issue or starting work. |
| Existing issues only | Choose a listed issue and follow the assignment process. |
| Guidelines not verified | Check the current README or contribution guide. Evidence may be missing, conflicting or expired. |

For example, [One-File-Tools](https://github.com/praveenscience/One-File-Tools/blob/main/Contributing.md#proposing-a-new-idea) provides a New Tool Idea template, and [50-LLD-Problems-Solved](https://github.com/Manu577228/50-LLD-Problems-Solved/blob/master/README.md) invites design problem suggestions. Always recheck the source and wait for maintainer approval. Acceptance, assignment and SWoC points are never guaranteed.

Maintainers can [request a correction or inclusion](https://github.com/EklavyPatel/SWoC-Radar/issues/new?template=project-information.yml) with public evidence. Requests are reviewed before publication.

[Mobile project list](docs/v3/screenshots/after-projects-390.png) · [Mobile project details](docs/v3/screenshots/after-drawer-390.png). Screenshots use a public snapshot from 27 December 2026. Counts change as the index refreshes.

## Issue recommendations

Discover now links directly to **Find my first issue** and **Personalize with GitHub**. The guide checks issue-specific skills and estimated scope separately from project technologies. It can return fewer than five results. Expand **Why this pick** for the evidence. **SWoC-labelled only** is a filter. **Prioritize SWoC-labelled issues** changes ordering. Neither guarantees eligibility.

See the [comparison](docs/v2.1/recommendation-benchmarks.md), [profile sampling](docs/v2.1/profile-analysis.md), [coverage audit](docs/v2.1/coverage-analysis.md) and [local release checks](docs/v2.1/deployment-checklist.md). The [description migration](docs/v2.1/markdown-root-cause.md) requires approved collector refreshes. Run `python -m collector.main --dry-run-migration` for a read-only local estimate.

## Contributor tools

Open **Preferences** or the **command palette** to use the new setup tools. Try `npm run demo` for a separate demonstration inventory or follow the real collection steps below.

- **Find my first issue** builds a shortlist of up to five checked beginner opportunities. Save the draft, change interests or start again. Time preferences use explicit estimates only.
- **Personalize with GitHub** reads public project metadata on demand. Review suggestions before merging or replacing skills. An observed language does not prove expertise. [Profile review](docs/v2/profile-personalization.md) covers sampling and disconnect.
- **Check availability now** compares one fresh GitHub observation with the scheduled snapshot. [Verification](docs/v2/live-verification.md) and profile review share a browser queue capped at 32 requests per hour per instance, subject to lower upstream limits. GitHub sees the requested account or issue path. No token, background polling or profile upload.
- **Top picks** and [ranking](docs/v2/recommendation-engine.md) consider skill fit, difficulty, availability, [competition](docs/v2/competition-analysis.md), [team replies](docs/v2/maintainer-insights.md), freshness and clarity. Confidence describes evidence quality. Explicit SWoC labels can receive priority but never guarantee credit.
- Simple and advanced filters, code-preserving Markdown and personal tracker progress work on phones and desktops. Read [compatibility](docs/v2/data-compatibility.md), [flags](docs/v2/feature-flags.md) and [deployment](docs/deployment.md).

## Find an issue

Choose your stack in Preferences or start with a suggested skill. The project radar ranks projects by the number of likely available issues. Select a dot or project name to explore those issues. On smaller screens open Project radar from the feed.

Use `/` to search, `#128` for an exact issue number, `J` and `K` to move between issues, `Enter` to inspect one and `Esc` to close the drawer. Open Evidence coverage to check when the data was collected and see incomplete checks. Always check the source issue before starting.

## Discovery tools

| Action | How it works |
| --- | --- |
| Daily picks | See up to ten likely available issues, one per repository. Picks prioritize your matches, then activity on the snapshot day and score. |
| Searches | Filter Discover, open Searches and name the current search. Review new matches and mark them seen when ready. Store up to 12 searches in the current browser. |
| Alerts | The bell lists assignment removals detected within seven days. It updates on a fresh page load. No notification permission or background service is needed. |
| Compare | Select the comparison icon beside the bookmark on two or three cards. Review fit, difficulty, competition and source evidence [side by side](submission/screenshots/live/comparison.png). Swipe on a phone to see a third column. Selection lasts for this tab session until reload. |
| Share | Copy a link that includes the query, sort order and filters. Check the search text before sharing. Scores, skill preferences, notes and saved issue IDs stay private. Results depend on the recipient’s profile, bookmarks and snapshot. |
| Command palette | Press Ctrl+K or ⌘K or tap the terminal icon. Type a command and use arrow keys and Enter to select it. Escape closes the palette. |
| Star on GitHub | Opens the repository for a voluntary star. The count is sampled at collection time and hidden if unavailable. |

## Start locally

Use Ubuntu 24.04 or newer with Python 3.12+ and Node 22.12+. Run commands from this directory. If Node is missing, install a recent Node 22 LTS release using your preferred version manager. With nvm installed, run the following.

```bash
sudo apt update
sudo apt install -y python3 python3-venv git
nvm install 22
nvm use 22
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run demo
```

Open the local address printed by Vite. Select **Preferences**, choose Python and pandas, select Beginner, and show recommendations. Inspect **View evidence** and **Why this matches**. Save a result and add it to your tracker. The demo uses separate storage and never writes to GitHub. Stop Vite with Ctrl+C before switching modes on the same port.

## Collect real data

The [Season 7 directory](https://www.swoc.in/projects) is the default source. The collector reads the public embedded project array first. It validates GitHub URLs and repository IDs. The checked-in dated text capture contains 177 public links as observed on 24 December 2026. Membership can change.

For an anonymous trial, start with **one** repository. Use a fresh workspace or separate copy if experimenting with a different registry. A large reduction guard protects existing inventories.

```bash
source .venv/bin/activate
head -n 1 config/season7-2026-12-24.txt > /tmp/radar-one.txt
python -m collector.main --manual --urls /tmp/radar-one.txt --budget 20
npm run dev
```

For a full refresh, optionally set a public-read GitHub token in the collector shell. Never put it in a VITE variable. The .env.example file documents the name. The collector reads environment variables directly.

```bash
source .venv/bin/activate
read -rsp 'GitHub token: ' GITHUB_TOKEN
export GITHUB_TOKEN
python -m collector.main --refresh
unset GITHUB_TOKEN
npm run dev
```

For later incremental runs use `python -m collector.main`. The --refresh flag forces directory verification. To supplement the directory, put an array of HTTPS GitHub repository URLs in config/repositories.json. To use only configured and file URLs run `python -m collector.main --manual --urls config/season7-2026-12-24.txt`. Validate any manually added project against current program rules.

If structured data and HTML anchors are absent, the optional rendered-page fallback requires Python Playwright.

```bash
python -m pip install playwright==1.65.1
python -m playwright install chromium
python -m collector.main --refresh --render
```

## Explore

- Search title, repository, issue number, labels, description and technologies. Narrow results by skill, difficulty, age, eligibility label, evidence completeness, competition or score. The default view excludes active work, assignments, blocked issues and linked open PRs. Include all statuses to inspect those.
- Inspect the public evidence before starting. Assignment requests indicate interest. Verified current assignees, explicit work, blocking labels and open closing references carry different meanings. Incomplete evidence never earns a green badge. See [availability rules](docs/availability-rules.md).
- Skills and interests in the issue weigh more than the project stack. Difficulty, availability, freshness, clarity, competition and optional project response evidence complete a 100-point heuristic. Inspect every component in [scoring](docs/scoring.md).
- Save references, export JSON and track personal progress in seven stages. Tracker states and notes stay on this device. Open Preferences to reset stored data. Changes since the last loaded snapshot are shown separately from creation dates.
- Review project counts and coverage. A SWoC label does not guarantee program credit. Always check the repository rules.

## Architecture

```mermaid
flowchart LR
  D[Season 7 directory or manual URLs] --> R[Validated repository registry]
  G[Public GitHub REST API] --> R
  G --> I[Incremental inventory]
  R --> I
  I --> E[Prioritized evidence checks]
  E --> S[Validated JSON snapshot]
  E --> C[Compact state on radar-data]
  C --> I
  S --> V[Static React application]
  L[Local preferences and tracker] <--> V
```

Python uses requests, Pydantic and the standard HTML parser. The client uses strict TypeScript, React, Vite, Tailwind CSS, Lucide, Motion, React Router HashRouter, Zod and native dialog controls. No server, database, paid model or normal-use authentication is required. [Architecture details](docs/architecture.md) explain reconciliation and retention.

Each scheduled run checks the official directory for additions and verifies new repository links before scanning them. Full reconciliation runs daily to recheck existing repositories, redirects and unavailable links. A failed directory read retains the previous registry.

Guideline checks run after issue collection and verification. Each refresh can use up to 12 spare requests within the existing budget. The collector reuses unchanged files, resumes partial checks, revisits evidence after seven days and expires automated evidence after fourteen days. A busy issue queue can delay enrichment. Reviewed [contribution preferences](config/contribution_preferences.json) have their own expiry dates. A template alone or a low issue count cannot establish an invitation.

The default limits in config/settings.json are 3,200 calls per run, 30 remaining requests reserved, 1,800 deep candidates, 25 pages per list and 3,000 seconds. GitHub response headers can shorten a run. The collector is sequential, caches local ETags and backs off on secondary limits. CI carries only sanitized state between runners. Overdue checks run first. Spare capacity renews discussion evidence 8–12 hours before expiry and PR evidence 4–6 hours before expiry. Checks still expire after 24 and 8 hours respectively. Large inventories or delayed schedules may require multiple cycles. See [troubleshooting](docs/troubleshooting.md).

## Test and build

```bash
source .venv/bin/activate
ruff check collector tests/python
ruff format --check collector tests/python
python -m pytest -q
npm run check
npm run lint
npx prettier --check src tests/frontend tests/e2e
npm test -- --reporter=verbose
npx playwright install --with-deps chromium
npm run build:demo
npm run e2e
npm run build -- --base=/SWoC-Radar/
PAGES_BASE=/SWoC-Radar/ SMOKE=1 npm run e2e -- --grep 'production smoke'
```

The production smoke test requires a collected snapshot. The lint command resolves pinned ESLint and TypeScript parser versions through npm exec. Playwright intercepts local assets and outgoing test links. Use `npm run build` for a root deployment. After real collection, `npm run offline` creates dist-local/SWoC-Radar.html for viewing a frozen copy without a server. File URL storage varies by browser. Rebuild to refresh this copy.

## GitHub Actions and Pages

CI runs credential-free checks. Refresh Radar runs on application changes to main, manual dispatch and an hourly schedule. The persistence job updates radar-data. The publisher synchronizes the tested site to gh-pages and requests a Pages build. **A successful remote refresh updates radar-data even when publication is disabled.** Reserve it solely for generated state. Pages deployment is enabled for EklavyPatel/SWoC-Radar. Set ENABLE_PAGES_DEPLOY=false to pause it. Other repositories require ENABLE_PAGES_DEPLOY=true. Read the [deployment guide](docs/deployment.md) before enabling Actions. Verify free usage allowances for your account and repository.

## Privacy and limitations

Optional Google Analytics 4 uses cookies after opt-in on the production site to measure visits, returns and feature use. Change consent in Preferences. Search text, usernames, issue links, proposal drafts and notes are excluded. Drafts stay in the drawer until you close it. Radar never submits them. No registration, automatic comments or assignment requests.

Set the Actions repository variable `VITE_GA4_MEASUREMENT_ID` to the web stream ID to enable the choice. Leave it empty to disable Google Analytics. Turn off Enhanced measurement in the stream, including browser history page views, outbound clicks, site search and forms. Radar sends manual page views and selected interactions only.

Umami Cloud counts page views on the exact production URL only. The public website ID is configured in `src/analytics.ts`. Override it at build time with `VITE_UMAMI_WEBSITE_ID` or set that build environment variable to an empty string to disable Umami. Changes take effect on the next production build.

With Umami enabled, opening a visible page sends a count even if the consent banner is unanswered. A stored decline, Do Not Track or Global Privacy Control prevents Umami requests. Declining stops future counts. The [Umami endpoint](https://docs.umami.is/docs/api/sending-stats) receives the website ID, hostname, canonical page path and title, plus normal connection information such as IP address and browser headers. Radar omits cookies, referrers, queries, fragments and user IDs. Page views can include repeat visits and blocked requests can leave gaps. Umami reports separately from GA4.

Issue Markdown renders through an allowlist of React elements. Raw HTML and automatic image loads are disabled. Never share state/cache, tokens, local notes or .env files. Public snapshots contain issue excerpts, relevant links and public assignee logins. Private or offline work may be invisible. English rules can miss indirect claims, ambiguous PR references and repository-specific conventions. Stale records and unscanned projects need manual verification. An unavailable snapshot displays recovery guidance.

## Development history

Codex inspected the public directory, implemented the collector and interface, wrote regression tests, and exercised phone and desktop workflows with Playwright. See [session notes](submission/codex-usage.md), [agent instructions](CODEX.md) and [verified status](STATUS.md). Future work includes broader language coverage, more project-specific label rules and longer live validation of budget fairness.

## License

© 2026 Eklavy Patel. SWoC Radar is licensed under the [MIT License](LICENSE). Third-party dependencies and public GitHub content retain their respective terms.

Independent community tool for SWoC contributors. Availability is estimated from public GitHub information. Always confirm on GitHub before starting work.
