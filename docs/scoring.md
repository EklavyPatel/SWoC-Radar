# Heuristic match score

The V2 default uses the [seven-part model](v2/recommendation-engine.md). The following V1 formula remains available as a fallback.

The score is a ranking aid out of 100. It does not predict acceptance.

| Component | Rule |
| --- | --- |
| Skills, 35 | Each distinct selected skill or interest matched in the issue earns 15, plus 5 once for any specific match. Each selected project technology absent from the specific matches adds 5 up to 10. A skill found in both places counts only once. Cap the total at 35. Extra technologies cost nothing. |
| Difficulty, 25 | First-time and beginner profiles target beginner work, intermediate adds medium, experienced includes advanced. Within range award 25 for any or preferred difficulty and 15 for a different preference. Above range earns 5. Unknown and conflicting earn zero. |
| Availability, 20 | Likely available earns 20. Interest earns 8. Other states earn zero. |
| Freshness, 10 | Round 10 × 2 raised to the power of negative age in days divided by 14. Use the newer of creation and checked human activity or reopening. |
| Clarity, 5 | One each for expected behavior, reproduction steps, criteria, a concrete action and a file or testing cue in the excerpt. |
| Competition, 5 | Complete checks earn max(0, 5 − 2 × distinct active claimants). Incomplete checks earn zero. |

Sort ties by human activity descending, complete evidence first and numeric issue ID ascending. The default profile includes uncertain issues and hides assigned, blocked, linked and potentially active work. Preferences can hide uncertain results. The availability filter can reveal excluded statuses. Today means the trailing 24 hours. Newly unassigned filters the last seven days.
