import { aliases, type Project, type Profile, type Issue } from "./data";
import { preference, labels } from "./contribution";
export const views = {
  all: "All projects",
  ideas: "Open to ideas",
  skills: "Recommended for you",
  few: "Few indexed issues",
};

export function projectView(search: string): keyof typeof views {
  const view = new URLSearchParams(search).get("view");
  return view === "ideas" || view === "skills" || view === "few" ? view : "all";
}

export const sorts = [
  "Best match",
  "Recently active",
  "Alphabetical",
  "Most available issues",
  "Fewest indexed issues",
  "Discover something new",
];
export const defaults = {
  q: "",
  technology: "Technology",
  language: "Language",
  category: "Category",
  preference: "Contribution preference",
  activity: "Activity",
  sort: sorts[0],
};
export type ProjectFilters = typeof defaults;
const normalize = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^node js$/, "node.js");
export function distinct(values: string[]) {
  const found = new Map<string, string>();
  for (const value of values) {
    const tag = aliases.get(normalize(value)) || value.trim();
    if (tag && !found.has(normalize(tag))) found.set(normalize(tag), tag);
  }
  return [...found.values()];
}
export const technologies = (p: Project) =>
  distinct([...p.skills, p.language, ...p.stack]);
export const hasSkills = (u: Profile) =>
  !!(u.skills.length || u.preferred?.length || u.learning?.length);
function rotation(id: number, day: string) {
  let seed = 2166136261;
  for (const c of id + ":" + day)
    seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  seed = Math.imul(seed ^ (seed >>> 16), 0x85ebca6b);
  return (seed ^ (seed >>> 13)) >>> 0;
}
export function recommendProject(
  p: Project,
  profile: Profile,
  issues: Issue[],
  now: number,
  day: string,
  unavailable = false,
) {
  const tags = technologies(p);
  const stack = new Set(tags.map((s) => s.toLowerCase()));
  const match = (set: string[] = []) =>
    distinct(set).filter((s) => stack.has(s.toLowerCase()));
  const matched = match([...profile.skills, ...(profile.preferred ?? [])]);
  const learning = match(profile.learning).filter((s) => !matched.includes(s));
  const suitable =
    !!(matched.length || learning.length) && !match(profile.avoid).length;
  const guidance = preference(p, now, unavailable);
  const active = p.active && !unavailable;
  const available = issues.filter(
    (i) => i.status === "LIKELY_AVAILABLE" && i.complete && !i.stale,
  );
  const beginner = issues.filter((i) => i.difficulty === "Beginner");
  const pushed = p.pushed ? Date.parse(p.pushed) : 0;
  const recent = !!pushed && pushed <= now && now - pushed <= 30 * 86400000;
  const reasons: string[] = [];
  // Use evidence as tie-breakers within a skill tier. Missing data does not
  // enter a denominator or turn zero inventory into a negative signal.
  if (matched.length) reasons.push("Matches " + matched.join(", ") + ".");
  if (learning.length) reasons.push("Practice " + learning.join(", ") + ".");
  if (guidance.mode === "IDEAS_WELCOME")
    reasons.push("Public guidance invites proposals.");
  if (recent) reasons.push("Code pushed in the last 30 days.");
  const starter =
    ["Beginner", "First-time contributor"].includes(profile.experience) &&
    available.some((i) => i.difficulty === "Beginner");
  if (starter) reasons.push("Has a likely available beginner issue.");
  if (guidance.mode !== "UNKNOWN" && guidance.mode !== "IDEAS_WELCOME")
    reasons.push(
      "Public guidance says to " +
        (guidance.mode === "DISCUSS_FIRST"
          ? "discuss changes first."
          : "choose existing issues."),
    );
  if (!reasons.length)
    reasons.push(
      "Limited matching evidence. Check the repository for details.",
    );
  const technical =
    (matched.length
      ? 4 + Math.min(3, matched.length)
      : learning.length
        ? 2
        : 0) + Number(match(profile.preferred).length > 0);
  const context =
    Number(recent) + Number(starter) + Number(guidance.mode !== "UNKNOWN");
  const score = (suitable ? technical : 0) * 10 + context;
  return {
    p,
    tags,
    matched,
    learning,
    suitable,
    active,
    unavailable,
    issues,
    available,
    beginner,
    pushed,
    recent,
    reasons,
    score,
    ...guidance,
    rotation: rotation(p.id, day),
  };
}
export type Candidate = ReturnType<typeof recommendProject>;
export function discoverProjects(
  items: Candidate[],
  view: keyof typeof views,
  f: ProjectFilters,
  personalized: boolean,
) {
  const q = f.q.trim().toLowerCase();
  const rows = items.filter((r) => {
    const { p, tags } = r;
    if (view !== "all" && !r.active) return false;
    if (view === "ideas" && r.mode !== "IDEAS_WELCOME") return false;
    if (view === "skills" && personalized && !r.suitable) return false;
    if (view === "few" && (!p.scanned || r.issues.length > 3)) return false;
    if (
      f.technology !== defaults.technology &&
      !tags.some((t) => normalize(t) === normalize(f.technology))
    )
      return false;
    if (f.language !== defaults.language && p.language !== f.language)
      return false;
    if (f.category !== defaults.category && p.category !== f.category)
      return false;
    if (f.preference !== defaults.preference && labels[r.mode] !== f.preference)
      return false;
    if (
      f.activity !== defaults.activity &&
      f.activity !==
        (r.unavailable
          ? "Unavailable"
          : !p.active
            ? "Inactive"
            : r.recent
              ? "Pushed within 30 days"
              : r.pushed
                ? "Older activity"
                : "Activity unknown")
    )
      return false;
    return (
      !q ||
      [p.project, p.full, p.description, ...tags]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  });
  const order = (a: Candidate, b: Candidate) => {
    switch (f.sort) {
      case sorts[1]:
        return b.pushed - a.pushed;
      case sorts[2]:
        return a.p.project.localeCompare(b.p.project);
      case sorts[3]:
        return b.available.length - a.available.length;
      case sorts[4]:
        return a.issues.length - b.issues.length;
      case sorts[5]:
        return a.rotation - b.rotation;
      default:
        return (
          Number(b.active) - Number(a.active) ||
          b.score - a.score ||
          a.rotation - b.rotation
        );
    }
  };
  return rows.sort((a, b) => order(a, b) || a.p.full.localeCompare(b.p.full));
}
export function worthExploring(items: Candidate[], personalized: boolean) {
  const pool = items.filter(
    (r) =>
      r.active &&
      (!personalized || r.suitable) &&
      (r.mode === "IDEAS_WELCOME" || (r.p.scanned && r.issues.length <= 3)),
  );
  pool.sort(
    (a, b) =>
      Math.floor(b.score / 10) - Math.floor(a.score / 10) ||
      a.rotation - b.rotation,
  );
  const seen = new Set<string>();
  const picks = pool.filter((r) => {
    const k = r.p.language || r.tags[0] || r.p.full;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return [...picks, ...pool.filter((r) => !picks.includes(r))].slice(0, 3);
}
