import type { Issue, Profile, Project } from "./data";
import config from "../config/recommendation21.json";
import { flags } from "./features";

const risks = Object.entries(config.risks).map(([name, pattern]) => ({
  name,
  re: new RegExp("\\b(?:" + pattern + ")\\b", "i"),
}));
const languages = new Set([
  "Python",
  "JavaScript",
  "TypeScript",
  "Java",
  "Go",
  "C",
  "C++",
  "C#",
  "Swift",
  "PHP",
  "Rust",
  "Kotlin",
  "React",
  "Angular",
  "Vue",
  "Spring Boot",
  "Django",
  "Next.js",
  "Node.js",
  "FastAPI",
  "Flask",
]);
const memo = new WeakMap<Issue, ReturnType<typeof inspect>>();
function inspect(i: Issue) {
  const text = i.title + " " + i.description;
  const docs =
    /\b(docs?|documentation|readme|typo|broken link|document|walkthrough)\b/i.test(
      i.title + " " + i.labels.join(" "),
    );
  const files = new Set(
    text.match(/[\w./-]+\.(?:tsx?|jsx?|py|css|md|go|rs|php|java|sql)\b/gi),
  );
  const focus =
    files.size === 1 ||
    /\b(typo|broken link|alignment|accessibility|unit test[s]?|regression test|aria-label|single file|validation message|replace|rename)\b/i.test(
      text,
    );
  const guidance =
    /\b(expected|steps|acceptance|reproduce|should|must|criteria)\b/i.test(
      text,
    );
  const steps = (i.description.match(/(?:^|\s)(?:\d+\. |[-*] \[ \])/gm) || [])
    .length;
  const changes =
    /\b(implement|add|fix|replace|update|remove|change|migrate|require|enforce|rewrite|refactor|prevent|create|build|integrate|execute|validate|ensure|introduce)\b/i.test(
      text,
    );
  const prerequisites = docs
    ? []
    : risks.filter((r) => r.re.test(text)).map((r) => r.name);
  const broad =
    files.size >= 4 ||
    steps >= 6 ||
    /\b(across (?:all|multiple)|entire (?:system|app)|multi[- ]module)\b/i.test(
      text,
    );
  const sensitive =
    prerequisites.length > 0 && (changes || broad || prerequisites.length > 1);
  const scope =
    !docs &&
    ((broad && (changes || sensitive)) ||
      (sensitive && prerequisites.length >= 2))
      ? "Advanced scope"
      : sensitive || (!docs && broad)
        ? "Requires familiarity"
        : docs || focus
          ? "Highly suitable"
          : changes || guidance || files.size
            ? "Suitable"
            : "Unknown";
  const reason =
    prerequisites.length && sensitive
      ? prerequisites.join(", ")
      : docs
        ? "Documentation task"
        : broad
          ? "Several steps or files"
          : files.size === 1
            ? "One named file"
            : focus
              ? "Focused change"
              : guidance
                ? "Explicit task guidance"
                : changes
                  ? "Specific change requested"
                  : "Scope unclear";
  const estimate = text.match(
    /(?:estimated (?:time|effort)|time estimate)\s*[:=-]\s*(\d+(?:\.\d+)?)\s*(minutes?|hours?|days?)\b/i,
  );
  const hours = estimate
    ? Number(estimate[1]) *
      (/^m/i.test(estimate[2]) ? 1 / 60 : /^d/i.test(estimate[2]) ? 24 : 1)
    : null;
  return {
    docs,
    scope,
    prerequisites,
    reason,
    confidence:
      docs || files.size || prerequisites.length > 1 ? "Moderate" : "Low",
    hours,
    estimate: estimate?.[0],
  };
}
export function scopeOf(i: Issue) {
  let result = memo.get(i);
  if (!result) {
    result = inspect(i);
    memo.set(i, result);
  }
  return result;
}
export function fit(i: Issue, p: Project, u: Profile) {
  const scope = scopeOf(i);
  const wantsDocs =
    u.interests.includes("Documentation") || u.skills.includes("Documentation");
  const documentation = scope.docs && wantsDocs;
  const confirmed = u.skills.filter(
    (x) => !flags.enableProfilePersonalization || !u.avoid?.includes(x),
  );
  const direct = confirmed.filter(
    (s) =>
      i.skills.includes(s) &&
      (s !== "Machine Learning" ||
        !(
          /\bml-dsa\b/i.test(i.title + " " + i.description) &&
          !i.skillLabels?.includes(s)
        )) &&
      (!scope.docs ||
        wantsDocs ||
        i.title.toLowerCase().includes(s.toLowerCase())),
  );
  if (documentation && !direct.includes("Documentation"))
    direct.push("Documentation");
  const project = confirmed.filter(
    (s) => p.skills.includes(s) && !direct.includes(s),
  );
  const learning = flags.enableProfilePersonalization
    ? i.skills.filter((s) => u.learning?.includes(s) && !direct.includes(s))
    : [];
  const related = i.skills.filter(
    (s) =>
      !direct.includes(s) &&
      config.ecosystems.some(
        (g) => g.includes(s) && confirmed.some((k) => g.includes(k)),
      ),
  );
  const missing = i.skills.filter(
    (s) => languages.has(s) && !direct.includes(s),
  );
  const incompatible =
    !documentation && missing.some((s) => !related.includes(s));
  return {
    scope,
    direct,
    project,
    related,
    missing,
    learning,
    documentation,
    incompatible,
  };
}
export function personalized(u: Profile) {
  return !!(u.skills.length || u.interests.length || u.learning?.length);
}
