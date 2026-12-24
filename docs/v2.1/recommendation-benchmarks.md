# Guided recommendation benchmark

Same published snapshot `f00bb03e7423484d92a17f4d463de8c2`, time fixed to 2026-12-24 12:11:02 UTC. Compared the preserved V2 guide with V2.1 over 383 complete likely-available beginner records across 49 repositories, including 18 labelled opportunities. This isolates ranking from the upcoming description migration. It cannot establish the effect of a refreshed inventory. No acceptance, actual completion times or success probabilities were measured.

A through F follow the requested profiles. G reproduces Python and pandas, first contribution, bug fixes and one to three hours. Each cell shows V2 → V2.1. Direct counts require selected issue skills. Related counts include ecosystem or repository evidence only. Suitability counts use the same estimated highly suitable or suitable rubric for both models. Risk counts flag advanced scope, incompatible stack or unavailability. Every returned row passed availability checks. No explicit fallback toggles were enabled.

| Profile | Candidate pool | Returned | Direct | Related | Suitable | SWoC label | Repositories | Risk |
|---|---|---|---|---|---|---|---|---|
| A Python, pandas, NumPy | 243→2 | 5→2 | 1→2 | 3→0 | 2→2 | 2→0 | 5→2 | 1→0 |
| B React, TypeScript, CSS | 316→18 | 5→5 | 4→5 | 1→0 | 3→5 | 1→1 | 5→4 | 1→0 |
| C Documentation, Git | 81→63 | 5→5 | 5→5 | 0→0 | 4→5 | 2→2 | 5→4 | 0→0 |
| D Java, Spring Boot | 46→1 | 5→1 | 0→1 | 0→0 | 4→1 | 2→0 | 5→1 | 2→0 |
| E Python, ML, data science | 211→0 | 5→0 | 4→0 | 1→0 | 3→0 | 0→0 | 5→0 | 3→0 |
| F Documentation interest only | 72→33 | 5→5 | — | — | 5→5 | 2→2 | 5→4 | 0→0 |
| G Python, pandas | 243→2 | 5→2 | 1→2 | 3→0 | 2→2 | 2→0 | 5→2 | 1→0 |

Across A–E, 14/25 → 13/13 direct matches, with sharply reduced coverage. E had no qualifying data-science work. Across A–F, label share fell from 9/30 to 5/18. Do not interpret the smaller results as a general accuracy guarantee. F matched the documentation task itself in 2/5 → 5/5. G fell from one direct, three related and one unrelated to two direct, zero related and zero unrelated. Both Python tasks were independently checked against public bodies, [exception handling](https://github.com/Kuldeeep18/Smart-Link-Intelligence/issues/9) and [explicit test encoding](https://github.com/anubhab7105/Assembly/issues/193). Neither requires pandas or has a recognized SWoC label. No time estimate was verified. The first requires reviewing six exception handlers. The second may require a Windows-equivalent environment.

## Interpretation

V2 counted interests as technical skills and accepted project-only evidence. V2.1 separates technical evidence, category preferences and scope. The configurable point ceilings are 35 technical, 20 experience and scope, 20 complete availability, 10 program label, 5 competition, 5 clarity, 3 freshness and 2 responses. This shifts weight away from sparse response observations. Missing responses get one neutral point. A direct match starts at 24, another adds nine, and labels, preferences and matching interests can add two each. Documentation intent can match a documentation task. Learning, ecosystem and project-only matches receive 10, 7 and 4 respectively. Incomplete evidence caps at 54, incompatible stacks at 45, generic unrelated personalized work at 39 and beginner advanced scope at 49. The drawer explains capped scores. Disable enableRecommendation21 for V2.

Strict recommendations require complete, low-competition beginner issues, appropriate scope and direct fit. Interests are checked separately. Short windows favor focused changes and reject explicit estimates over budget. Additional options require consent. Within five ordering points the guide favors an unseen repository. A labelled issue gains ten points before diversification. The optional feed preference adds three ordering points separately. Label-only filtering is strict. WOCS and SWoC27 remain unconfirmed. There is no assumption of award eligibility.

## Repeat

Use a retained published JSON file with the same snapshot ID or a matching subset. The local benchmark input is /tmp/swoc21/matches.json. Active snapshot retention may remove the original.

```sh
node_modules/.bin/esbuild scripts/benchmark21.ts --bundle --platform=node --format=esm --define:import.meta.env.MODE=\"test\" --outfile=/tmp/radar-benchmark.mjs
node /tmp/radar-benchmark.mjs /tmp/swoc21/matches.json
```

Output columns are profile, model, pool, returned, distinct projects, direct, related, neither, suitable, labelled, complete, risk and documentation. Zero results have no rate denominator. Profiles overlap. This is an internal rule comparison with spot checks, not independently labelled ground truth.
