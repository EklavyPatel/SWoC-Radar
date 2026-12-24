# Troubleshooting

- **No snapshot**. Start with npm run demo for synthetic data. For real data run the collector from the repository root and check its JSON summary. Never copy demo data into public/data.
- **Unreachable directory**. Check robots rules and public site availability. Try the dated text list with --manual --urls or maintain config/repositories.json. Browser rendering is optional and respects the same restrictions.
- **Budget exhausted**. Anonymous access can be too limited for the entire registry. Use a short manual list and a public-read token if appropriate. Check remaining quota and wait for reset. Increasing the local cap cannot raise GitHub limits.
- **Partial scans**. Check failed project names, timeouts, page cap and pending count. Large repositories exceeding the configured page limit require increasing the cap within your budget. Avoid treating missing results as a closure.
- **Stale or mismatched data**. Refresh the page after a successful run. Keep manifest and versioned JSON together. Check the base path if assets return 404. Offline mode reports a missing snapshot, while saved references and notes remain in browser storage.
- **Preferences missing**. Demo and production have separate keys. Browser profiles, ports and domains also isolate data. Export saved references before clearing storage. Private notes are excluded from export.
- **Tests cannot launch Chrome**. Use npx playwright install --with-deps chromium on Ubuntu. Restricted sandboxes may forbid browser subprocesses or network sockets.
