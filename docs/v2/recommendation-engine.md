# Ranking

The seven configurable caps in config/weights.json total 100. Scale each component relative to its default cap, round to whole points and clamp. The score is a heuristic for discovery. It is never a probability or a promise of credit.

- **Technical 30**. First distinct confirmed issue skill or interest adds 17. Subsequent matches add 10. A preferred match and explicit skill label can each add 3. Related project-only skills add 3 each up to 6. Learning matches add 4 each up to 8. Unconfirmed profile detections earn nothing.
- **Difficulty 20**. Scale the original documented experience rule by 0.8 and inferred difficulty by another 0.7. Unknown and conflicting labels earn zero.
- **Availability 20**. Fresh complete likely available earns 20 and interest earns 8. The UI applies expiry before scoring. Closed, locked, blocked, assigned, excluded and in-progress opportunities receive no V2 match points.
- **Competition 10**. Low earns 10, moderate 5, otherwise zero.
- **Project responses 10**. Observed fraction times ten, with a neutral five when missing or disabled.
- **Freshness 5**. Five with a half-life of 14 days from creation or latest observed human activity.
- **Clarity 5**. V1 checks plus explicit problem or requirements language and concrete documentation titles. Capped at five.

SWoC preference adds three sorting points for an explicit non-excluded program label. No change to displayed score. Tie order is activity, completeness, then immutable ID. For best matches across repositories, favor unseen projects in the first ten until five appear and avoid a third consecutive result from one repository when an alternative is within five ranking points. Sort the whole result set before slicing. Explicit repository and metric sorts bypass this step.

Daily picks, personalized selections and the first guide have distinct selection rules. The guide requires checked low-competition beginner opportunities, prefers multiple projects and uses explicit estimates only as a small bonus. A selection can be empty.
