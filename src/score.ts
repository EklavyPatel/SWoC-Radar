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
  const specific = [
    ...i.skills.filter((s) => u.skills.includes(s)),
    ...categories.filter((s) => u.interests.includes(s)),
  ];
  const general = p.skills.filter(
    (s) => u.skills.includes(s) && !specific.includes(s),
  );
  const match = Math.min(
    35,
    new Set(specific).size * 15 +
      (specific.length ? 5 : 0) +
      Math.min(10, general.length * 5),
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
  const parts = [
    match,
    difficulty,
    i.status === "LIKELY_AVAILABLE"
      ? 20
      : i.status === "INTEREST_SHOWN"
        ? 8
        : 0,
    Math.round(10 * 2 ** (-Math.min(days(i.created), days(i.activity)) / 14)),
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
