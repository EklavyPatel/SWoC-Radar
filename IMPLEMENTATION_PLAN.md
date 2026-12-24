# SWoC Radar
- [x] Inspect workspace and Season 7 directory. Public HTML shows an empty search shell. Verify rendered results separately. No confirmed documented feed.
- [x] Registry and read-only inventory with bounded requests
- [x] Evidence, classification and collector tests
- [x] Atomic versioned data and compact state
- [x] Responsive discovery, personalization, detail and personal lists
- [x] Live validation where reachable (partial sample only)
- [x] CI and gated Pages refresh
- [x] Browser journeys, visual review, performance
- [x] Submission and docs

## Contracts and design review
Manifest v1 selects one immutable JSON snapshot of repositories and issues keyed by numeric GitHub IDs, closure history and coverage. Unknown is the fallback for incomplete checks. Local preferences never leave the device.

Contributors scan for an actionable issue then check its sources. Replace dashboard tiles with an inline inventory summary. Use a custom contour radar sweep behind the right side of a shallow masthead, left-aligned type and high-contrast status icons. Ink #101216, slate #191d24, chalk #f3f5fa, mist #a3acbd, mint #63e6b0. Humanist system sans for prose, monospace for references.
Desktop 1024–1440 [nav] [headline | radar] [filters | search, shortcuts, results]
Phone 320–390 and tablet 768 [nav] [headline] [search] [filter sheet trigger] [one column issues]
Check stale, empty, missing and populated surfaces and keyboard controls.

## Evidence log
- Public HTML contains an inline PROJECTS JSON array and rendered article.card links. Parse structured data first.
- Captured 177 distinct URLs, sampled three inventories using read-only Playwright requests. Production subpath smoke loaded 28 real issues.
- Browser review found no horizontal overflow at six widths. Screenshots show fixtures.

## Contributor workspace revision
- [x] Isolate unavailable registry entries, increase useful evidence checks and test additional discussion language.
- [x] Rework matching, filters, onboarding and responsive layout.
- [x] Verify deployed inventory, record live production screenshots and update handoff.
- [ ] Confirm a schedule-triggered refresh independently of push-triggered runs.

The current capture wastes wide monitor space beyond 1240 px and buries project navigation. Use a three-column desktop workspace [stack and filters | ranked issues | interactive project radar and shortcuts]. At 1024 collapse the radar into a drawer. At 768 and below both side tools become sheets. Keep the feed primary on 320, 375 and 390. Choose ink #0e0f16, slate #181a25, violet #b29aff, mint #64e4bc, muted #aab1c8 and white #f4f5ff. Use system sans for titles and monospace for short repository references. The radar must filter real projects and explain its ranking. Include keyboard controls, motion reduction, accessible text and visible empty, offline, loading, storage error, and incomplete states.

## Challenge submission updates
- [x] Remove the project license and add the requested copyright notice.
- [x] Verify the Star link on the live desktop and mobile site.

## Discovery tools
- [x] Add saved filter searches with unread results, a personalized daily shortlist and in-app unassignment alerts.
- [x] Add issue comparison, safe share links, command palette and collector-sourced star count.
- [x] Test local persistence and shared filters, run CI and check the deployed website. No PWA or mobile app.
