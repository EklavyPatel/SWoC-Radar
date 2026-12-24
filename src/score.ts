import {
  interests,
  days,
  experience,
  levels,
  type Issue,
  type Profile,
  type Project,
} from "./data";
export const caps = [35, 25, 20, 10, 5, 5];
export const names = [
  "Skill match",
  "Difficulty",
  "Availability",
  "Freshness",
  "Clarity",
  "Competition",
];
export function types(i: Issue) {
  const text = [i.title, ...i.labels, ...i.skills].join(" ");
  return interests.filter((_, k) =>
    [
      /\b(bug|fix|defect)\b/i,
      /feature|enhancement/i,
      /docs|documentation|readme/i,
      /\btests?\b|\btesting\b|pytest|vitest|jest/i,
      /\bui\b|design|ux/i,
      /data science|pandas/i,
      /machine learning/i,
      /\bback[ -]?end\b|\bapi\b|\bserver\b/i,
      /\bfront[ -]?end\b|\breact\b|\bvue\b|\bcss\b/i,
    ][k].test(text),
  );
}
export function score(i: Issue, p: Project, u: Profile, categories = types(i)) {
  const core = factors(i, p, u, categories);
  const { specific, general } = core;
  const match = Math.min(
    35,
    new Set(specific).size * 15 +
      (specific.length ? 5 : 0) +
      Math.min(10, general.length * 5),
  );
  return legacy(i, core, match);
}
function factors(i: Issue, p: Project, u: Profile, categories: string[]) {
  const specific = [
    ...i.skills.filter((s) => u.skills.includes(s)),
    ...categories.filter((s) => u.interests.includes(s)),
  ];
  const general = p.skills.filter(
    (s) => u.skills.includes(s) && !specific.includes(s),
  );
  const limit = [0, 0, 1, 2][experience.indexOf(u.experience)] ?? 0;
  const level = levels.indexOf(i.difficulty);
  const difficulty =
    level < 0 || level > 2
      ? 0
      : level > limit
        ? 5
        : u.difficulty === "Any" || u.difficulty === i.difficulty
          ? 25
          : 15;
  const clarity = [
    /expected|should/i,
    /reproduc|steps/i,
    /acceptance|criteria|\[ \]/i,
    /\b(add|fix|replace|implement|update|remove|write)\b/i,
    /\w+\.\w+|\btest/i,
  ].filter((r) => r.test(i.description)).length;
  const freshness = 2 ** (-Math.min(days(i.created), days(i.activity)) / 14);
  return { specific, general, difficulty, clarity, freshness };
}
function legacy(
  i: Issue,
  {
    specific,
    general,
    difficulty,
    clarity,
    freshness,
  }: ReturnType<typeof factors>,
  match: number,
) {
  const parts = [
    match,
    difficulty,
    i.status === "LIKELY_AVAILABLE"
      ? 20
      : i.status === "INTEREST_SHOWN"
        ? 8
        : 0,
    Math.round(10 * freshness),
    clarity,
    i.complete && i.competition !== null
      ? Math.max(0, 5 - 2 * i.competition)
      : 0,
  ].map((x) => (Number.isFinite(x) ? x : 0));
  return {
    parts,
    total: parts.reduce((a, b) => a + b, 0),
    specific: [...new Set(specific)],
    general,
  };
}

import weights from "../config/weights.json";
import { flags } from "./features";
import { competition } from "./competition";
export const capsV2 = [
  weights.technical,
  weights.difficulty,
  weights.availability,
  weights.competition,
  weights.responses,
  weights.freshness,
  weights.clarity,
];
export const namesV2 = [
  "Skill match",
  "Difficulty",
  "Availability",
  "Competition",
  "Project responses",
  "Freshness",
  "Clarity",
];
export function unavailable(i: Issue) {
  return !!(
    i.liveClosed ||
    i.assignees.length ||
    i.locked ||
    i.excluded ||
    ["ASSIGNED", "BLOCKED", "LINKED_OPEN_PR", "POSSIBLY_IN_PROGRESS"].includes(
      i.status,
    )
  );
}
export function recommend(
  i: Issue,
  p: Project,
  u: Profile,
  categories = types(i),
) {
  if (!flags.enableRecommendationV2) return score(i, p, u, categories);
  const old = factors(i, p, u, categories);
  const known = [...new Set(old.specific)],
    related = old.general;
  const learning = flags.enableProfilePersonalization
    ? i.skills.filter((s) => u.learning?.includes(s) && !known.includes(s))
    : [];
  const preferred =
    flags.enableProfilePersonalization &&
    known.some((s) => u.preferred?.includes(s));
  const labels = known.some((s) => i.skillLabels?.includes(s));
  const technical =
    (known.length ? 17 + 10 * (known.length - 1) : 0) +
    (preferred ? 3 : 0) +
    (labels ? 3 : 0) +
    Math.min(6, related.length * 3) +
    Math.min(8, learning.length * 4);
  const difficulty =
    old.difficulty * 0.8 * (i.reason.startsWith("Inferred") ? 0.7 : 1);
  const complete = i.complete && !i.stale && !!i.verified;
  const available = complete && i.status === "LIKELY_AVAILABLE";
  const crowd = competition(i).grade;
  const competitionPoints = flags.enableCompetitionIntelligence
    ? crowd === "Low"
      ? 10
      : crowd === "Moderate"
        ? 5
        : 0
    : i.competition === null
      ? 0
      : Math.max(0, 5 - 2 * i.competition) * 2;
  const observed =
    flags.enableMaintainerInsights &&
    p.response &&
    p.response.sampled >= p.response.minimum
      ? p.response.rate
      : undefined;
  const clarity = Math.min(
    5,
    old.clarity +
      Number(
        /\b(problem|requirement|actual behavior|must)\b/i.test(i.description),
      ) +
      Number(
        categories.includes("Documentation") &&
          /\b(write|fix|update|add)\b/i.test(i.title),
      ),
  );
  const disabled = unavailable(i);
  const parts = [
    technical,
    difficulty,
    available ? 20 : complete && i.status === "INTEREST_SHOWN" ? 8 : 0,
    complete ? competitionPoints : 0,
    observed === undefined ? 5 : 10 * observed,
    5 * old.freshness,
    clarity,
  ].map((v, k) =>
    disabled || !Number.isFinite(v)
      ? 0
      : Math.min(
          capsV2[k],
          Math.round((v * capsV2[k]) / [30, 20, 20, 10, 10, 5, 5][k]),
        ),
  );
  return {
    parts,
    total: parts.reduce((a, b) => a + b, 0),
    specific: known,
    general: related,
  };
}
