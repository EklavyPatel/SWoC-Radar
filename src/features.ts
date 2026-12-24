const defaults = {
  enableRecommendation21: true,
  enableProfilePersonalization: true,
  enableLiveVerification: true,
  enableCompetitionIntelligence: true,
  enableFirstContributionMode: true,
  enableMaintainerInsights: true,
  enableRecommendationV2: true,
  enableDiverseRanking: true,
  enableAdvancedFilters: true,
  enableImprovedMarkdown: true,
  enableImprovedCoverage: true,
  enableEligibility: true,
  enableWorkspaceV2: true,
};
export type Features = typeof defaults;
export const flags: Features = { ...defaults };
export const browserLimits = {
  requests: 32,
  reserve: 5,
  timeout: 12000,
  cacheMs: 300000,
  maxBytes: 3000000,
};
