# Local review and later release

V2.1 is local. No commands in the release or rollback sections have been run. Use a normal authenticated clone of the original repository. The temporary Git directory in the audit workspace is for local comparison only. Never push its reconstructed history.

## Local checks

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m collector.main --dry-run-migration
ruff check collector tests/python
ruff format --check collector tests/python
python -m pytest -q
npm ci
npm run check
npm run lint
npx prettier --check src tests/frontend tests/e2e
npm test -- --maxWorkers=1
npm run build:demo
npx playwright install chromium
npm run e2e
npm run build -- --base=/SWoC-Radar/
npx vite preview --base=/SWoC-Radar/ --host 127.0.0.1 --port 4173
```

Open http://127.0.0.1:4173/SWoC-Radar/#/ with a validated local public/data snapshot. A fresh clone without local data can use `npm run demo -- --host 127.0.0.1` at http://127.0.0.1:5173/ instead. For a development snapshot from a configured public registry use `python -m collector.main --manual --budget 45` only in a disposable checkout. A limited anonymous budget might not suffice. Never commit state, caches, environment files or fixture output.

## Only after explicit approval

Download the local review patch separately. In a clean normal clone, inspect the patch before applying it. Run the local checks above before the push. If main moved, resolve and retest the changes against current main.

```sh
git fetch origin main
git switch -c fix/swoc-radar-v2.1 origin/main
git apply --check /tmp/swoc-radar-v2.1.patch
git apply --index /tmp/swoc-radar-v2.1.patch
git diff --cached --check
git diff --cached --stat
git commit -m "Stabilize SWoC Radar recommendations, previews and evidence retries"
git push -u origin fix/swoc-radar-v2.1
gh pr create --base main --head fix/swoc-radar-v2.1 --fill
gh pr checks fix/swoc-radar-v2.1 --watch
gh pr merge fix/swoc-radar-v2.1 --squash
gh run list --workflow refresh.yml --branch main --limit 3
```

The merge triggers the existing Refresh Radar workflow. Do not dispatch another refresh. Record the squash SHA, previous good artifact and manifest ID. Verify the new manifest, search, profile entry, guide, representative issue #562 and Pages paths. Monitor descriptionsPending until zero, failuresByStage, cooling, checked and response sample totals over several scheduled cycles. Do not erase the data branch.

## Rollback after a release

Use the exact release squash commit, reviewed from the merged pull request. Run in a clean normal clone. Review and merge the revert through the same checks.

```sh
git fetch origin main
git switch -c revert/swoc-radar-v2.1 origin/main
release=$(gh pr view fix/swoc-radar-v2.1 --json mergeCommit --jq .mergeCommit.oid)
git show --stat "$release"
git revert --no-edit "$release"
git push -u origin revert/swoc-radar-v2.1
gh pr create --base main --head revert/swoc-radar-v2.1 --fill
gh pr checks revert/swoc-radar-v2.1 --watch
gh pr merge revert/swoc-radar-v2.1 --squash
```

V2 ignores optional fields. No browser reset is needed. For a scoring-only rollback set enableRecommendation21 to false in src/features.ts and review that change instead. To undo an uncommitted patch in an otherwise clean clone, check and apply `git apply --reverse --check /tmp/swoc-radar-v2.1.patch` then `git apply --reverse /tmp/swoc-radar-v2.1.patch`. Preserve unrelated changes.
