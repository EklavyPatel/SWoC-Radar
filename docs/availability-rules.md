# Reading availability

The primary status follows this order. Independent signals appear in the drawer.

1. The current assignee list wins even after a withdrawal.
2. Locks, configured blocking or exclusion labels and explicit holds from owners, members or collaborators block work.
3. A verified open PR with a closing clause targeting this issue gets the linked badge. Draft status is recorded. Cross-project clauses need a qualified target. A cross-reference alone is weaker.
4. Missing checks, expired evidence and merged references to still-open issues require review. Failed scans preserve the last known assignment or block and mark records stale.
5. Open mentions and explicit recent work statements suggest work in progress. Closed unmerged PRs alone do not block. PR states are checked again when evidence expires.
6. Recent assignment requests show interest. An assignment request never changes GitHub assignment status.
7. Only complete fresh checks with no competing signal yield likely available.

Work labels such as WIP signal possible work. Only a GitHub assignee establishes assignment. Negation in a separate sentence does not cancel an explicit request. English rules strip quoted lines, code and examples, skip bots and track the latest substantive claim per login. Withdrawals clear only the author’s claim. A trusted reopening clears prior claims. GitHub reopening resets the comment window. Interest lasts seven days, work fourteen, with older statements retained as context. Statements over thirty days are marked historical. The parser cannot reliably interpret all languages, irony, edits or implicit project policies. Missing references and private work may be invisible.

Difficulty labels are normalized separately from invitations and program labels. Exact signals beat conservative text inference. Conflicts remain visible. To resolve a repository-specific label, set the exact owner/name key in the overrides object of config/label_mappings.json with normalized labels mapped to difficulty names. Verify eligibility and availability on GitHub.
