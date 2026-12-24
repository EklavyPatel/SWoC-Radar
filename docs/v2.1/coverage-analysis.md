# Evidence audit

The scheduled pipeline and its permissions are unchanged. Two observations from 24 December 2026 bracket a refresh that was already running before this upgrade. Neither measurement is a V2.1 result.

| Published UTC | Indexed | Deep | Pending | Deferred | Errors |
|---|---:|---:|---:|---:|---:|
| 11:46:55 | 4,623 | 4,077 (88.2%) | 546 | 514 | 32 |
| 12:11:02 | 4,623 | 4,580 (99.1%) | 43 | 0 | 43 |

[Existing workflow](https://github.com/EklavyPatel/SWoC-Radar/actions/runs/51582184018) used 1,323 requests and reused 4,067 checks. At audit time there were 176 projects, 175 scanned, no failed repository scans, 2,163 assigned issues and 1,577 likely available. Of 43 incomplete records, 35 had assignments. No stale inventory, expired verification or remaining budget deferrals explained this backlog. The job recorded 43 comment-count mismatches and no other issue errors. A PR lookup might still be needed after discussion verification. There is no evidence that a pending PR lookup caused these failures.

Largest backlogs were AI-dev-assistant (16), QuantumBilling (10), Open-Source-Contribution-Atelier (5), Nest (4) and pathfinder-ai (4). In two direct REST spot checks, OWASP/Nest #1432 reported two comments but exposed one and #4353 reported nine but exposed eight. Both update timestamps still matched inventory. The reason for the missing comments is unknown. A lower returned count cannot establish availability. There is no evidence of permanent scheduling starvation from these observations.

## Local changes and simulation

The 1,450-call budget, 30-call reserve, 900 candidates, two-hour cadence and 3,000-second deadline remain unchanged. Keep per-project rotation, persisted offsets, available-first ordering and one aged slot per four choices. Inventory precedes enrichment. Optional stars, guides and response aggregation follow it. The scheduler now stops at the runtime deadline. Skipped or failed work stays incomplete.

After count or assignment drift, the next attempt checks current issue identity and state first. Repeated disagreement backs off for 12 hours while incremental inventory still runs. A changed record can resume immediately. Diagnostics group failures by inventory, timeline, comments, assignment or pull. Expired, assigned, previously verified partial, deferred, cooling and migration counters can overlap. Never sum them for total pending.

The mocked one-issue drift test went from 0/1 to 1/1 only when refreshed metadata and complete discussion agreed. A persistent mismatch stayed 0/1 across two attempts and a cooldown with zero deep attempts. A changed inventory then reached 1/1. This demonstrates retry behavior only. The production backlog after V2.1 is unmeasured.

## Project responses

The latest audited snapshot contained 1,444 eligible observations across project pools, 45 sampled and only one project meeting the ten-sample threshold. smart-attendance had zero issues in the eligible observation pool. This is a legitimate age-window limitation there. Other projects can lack internal author IDs or earlier complete comment observations, particularly on retained V1 rows. The published snapshot cannot quantify each historical cause.

Use up to 40 open issues per repository aged two to ninety days. Only complete, fresh checks with author metadata and interpretable team comments count. Exclude bots, automated welcomes and author replies. Count OWNER, MEMBER and COLLABORATOR associations. Show the median among replies alongside the observed rate, including unanswered cases in its denominator. This is a selected open-issue sample. It cannot predict wait times.

Reconciliation restores author metadata. Reuse verified zero-comment observations and obtain remaining samples during normal enrichment. No separate response API requests. New summaries report missing authors and incomplete observations, expire after one day and contribute a neutral point when absent. Earlier summaries without timestamps remain readable.
