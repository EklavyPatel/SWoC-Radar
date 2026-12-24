# Build flags

Edit defaults in src/features.ts and rebuild. These typed flags are UI choices, never permissions. No user input can enable a disabled flag. Set every flag false for the legacy discovery interface and scoring path. Use the baseline tree for exact rollback.

| Flag suffix after enable | Scope |
| --- | --- |
| ProfilePersonalization | Public profile review and learning preferences |
| LiveVerification | User-initiated GitHub checks |
| CompetitionIntelligence | Competition details, badges and filters |
| FirstContributionMode | First issue wizard |
| MaintainerInsights | Repository sample display and scoring |
| RecommendationV2 | Seven components instead of six |
| DiverseRanking | Bounded best-match reranking |
| AdvancedFilters | Mode selector and extra selectors |
| ImprovedMarkdown | Lazy Markdown token display |
| ImprovedCoverage | Run diagnostics |
| Eligibility | Program label preference and wording |
| WorkspaceV2 | Top picks, loading indicators and tracker progress |

Collector additions are backward compatible and independent of UI flags. Disabled features keep stored values available for later reactivation.
