# Deployment guide

All local commands are read-only toward GitHub. No deployment is required for development.

When ready, create your own repository and review both workflow files before enabling Actions. Reserve the branch name radar-data exclusively for generated state. The refresh workflow replaces that branch history with a single sanitized commit using a force-with-lease guarded by its previous tip. It never pushes source changes. Do not store other files there. Ensure repository rules permit that branch update. Running the remote workflow persists state even while Pages is disabled.

1. Run CI. Use the default branch for manual dispatch of Refresh Radar. Check scan counts, errors, request usage, generated state and smoke results.
2. Keep EklavyPatel/SWoC-Radar configured for the gh-pages branch at root. Other repositories should select GitHub Actions. The original EklavyPatel/SWoC-Radar repository is opted in. Other repositories must explicitly opt in.
3. The base defaults to / for the owner's matching github.io repository and /repository-name/ elsewhere. Set PAGES_BASE to a slash-delimited path such as /swoc-radar/ or / for a custom domain.
4. Set ENABLE_PAGES_DEPLOY to the exact string true and manually dispatch a refresh when publication is approved. On the original repository, leaving the variable unset also allows deployment. Refreshes are scheduled at minute 23 each hour UTC. GitHub may delay or skip scheduled runs. Check the run history and the snapshot timestamp if coverage falls. Set it to false to stop further deployments. Changes to the application or refresh workflow on main also trigger a refresh.

The read job uses the automatic token for source and public REST reads. The state job and branch publisher have contents write in separate jobs. On the original repository the branch publisher synchronizes the validated Pages artifact to gh-pages and requests a Pages build. This respects the protected deployment branch. Other repositories use the official deploy-pages action with Pages write and OIDC. Concurrent refreshes are serialized. Failed checks prevent deployment. With a private repository, review Pages visibility and Actions allowances before enabling schedules.
