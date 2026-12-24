# V2.1 local checkpoint

Public source 7352675e59a06f1abb06b974c3c0d9417f13ad9f, tree 37b3cbf221db6d8a2b7fa2cbeb18de395b58b46d. Temporary local branch fix/swoc-radar-v2.1 uses an equivalent tree in /tmp/swoc21/repo. Inspect with `git --git-dir=/tmp/swoc21/repo --work-tree="$PWD" status -sb`. No remote writes or deployment authorized for V2.1. Preserve local notes and earlier captures.

- [x] 0 Source, data and test baselines
- [x] 1 Markdown and preview
- [x] 2 Versioned recovery
- [x] 3 Technical evidence
- [x] 4 Scope and scoring
- [x] 5 Program filters
- [x] 6 Discovery header
- [x] 7 Profile sampling
- [x] 8 Backlog and scheduling
- [x] 9 Response observations
- [x] 10 Responsive interaction
- [x] 11 Regression
- [x] 12 Benchmark
- [x] 13 Visual checks
- [x] 14 Build and handoff

Checks above record local implementation and review phases only. [Regression results](regression-report.md) include the serial test rerun and the measured cold-ranking cost. [Benchmarks](recommendation-benchmarks.md) compare the same published candidates. [Coverage](coverage-analysis.md) distinguishes observed production data from simulated retry outcomes.

- [ ] Install missing pinned ESLint parser and Chromium revision in an online test environment and run native scripts.
- [ ] Obtain release approval, use the [deployment checklist](deployment-checklist.md), monitor the version 3 migration and repeat benchmarks after the refresh. No V2.1 remote actions have been taken.
