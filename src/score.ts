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

import { responseRate } from "./Responses";
import config21 from "../config/recommendation21.json";
import { fit, personalized } from "./fit";
export const currentModel = () =>
  flags.enableRecommendationV2 && flags.enableRecommendation21;
export function scale() {
  if (!flags.enableRecommendationV2) return { names, caps };
  if (!currentModel()) return { names: namesV2, caps: capsV2 };
  return {
    names: [
      "Skill match",
      "Experience and scope",
      "Availability",
      "SWoC label",
      "Competition",
      "Clarity",
      "Freshness",
      "Project responses",
    ],
    caps: Object.values(config21.weights),
  };
}
const w = config21.weights;
export function rankIssue(
  i: Issue,
  p: Project,
  u: Profile,
  categories = types(i),
) {
  if (!currentModel()) return recommend(i, p, u, categories);
  const m = fit(i, p, u);
  const core = factors(i, p, u, categories);
  const complete = i.complete && !i.stale && !!i.verified;
  const crowd = competition(i).grade;
  const observed = flags.enableMaintainerInsights ? responseRate(p) : undefined;
  const blocked =
    unavailable(i) ||
    !p.active ||
    (flags.enableProfilePersonalization &&
      i.skills.some((s) => u.avoid?.includes(s)));
  const interest = categories.some((s) => u.interests.includes(s));
  const bonus =
    Number(m.direct.some((s) => i.skillLabels?.includes(s))) * 2 +
    Number(interest) * 2 +
    Number(
      flags.enableProfilePersonalization &&
        m.direct.some((s) => u.preferred?.includes(s)),
    ) *
      2;
  const technical = m.direct.length
    ? Math.min(
        35,
        24 + 9 * (m.direct.length - 1) + bonus + (m.documentation ? 7 : 0),
      )
    : m.learning.length
      ? 10
      : m.related.length
        ? 7
        : m.project.length
          ? 4
          : 0;
  const beginner = experience.indexOf(u.experience) < 2;
  const scopeWeights: Record<string, number> = {
    "Advanced scope": 0,
    "Requires familiarity": 0.35,
    Unknown: 0.5,
    "Highly suitable": 1,
    Suitable: 0.9,
  };
  const penalty = beginner ? scopeWeights[m.scope.scope] : 1;
  const parts = [
    Math.round((w.technical * technical) / 35),
    Math.round(
      ((w.scope * core.difficulty) / 25) *
        penalty *
        (i.reason.startsWith("Inferred") ? 0.7 : 1),
    ),
    complete
      ? i.status === "LIKELY_AVAILABLE"
        ? w.availability
        : i.status === "INTEREST_SHOWN"
          ? Math.round(w.availability * 0.4)
          : 0
      : 0,
    flags.enableEligibility && i.program.length && !i.excluded ? w.program : 0,
    complete && flags.enableCompetitionIntelligence
      ? crowd === "Low"
        ? w.competition
        : crowd === "Moderate"
          ? Math.round(w.competition / 2)
          : 0
      : 0,
    Math.min(
      w.clarity,
      core.clarity +
        Number(
          m.scope.docs || /\b(problem|requirement|must)\b/i.test(i.description),
        ),
    ),
    Math.round(w.freshness * core.freshness),
    Math.round(w.responses * (observed ?? 0.5)),
  ].map((v) => (blocked || !Number.isFinite(v) ? 0 : v));
  const total = parts.reduce((a, b) => a + b, 0);
  const cap = Math.min(
    100,
    !complete ? 54 : 100,
    personalized(u) && !m.direct.length
      ? m.learning.length || m.related.length
        ? 59
        : m.project.length
          ? 49
          : 39
      : 100,
    personalized(u) && m.incompatible ? 45 : 100,
    beginner && m.scope.scope === "Advanced scope" ? 49 : 100,
  );
  return {
    parts,
    total: Math.min(cap, total),
    specific: m.direct,
    general: m.project,
  };
}
