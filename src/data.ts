import { z } from "zod";
import dictionary from "../config/skill_mappings.json";

const str = z.string(),
  num = z.number().int().nonnegative(),
  list = z.array(str),
  time = z.iso.datetime(),
  bool = z.boolean();
const github = str.regex(
  /^https:\/\/github\.com\/[a-z\d_-]+\/[\w.-]+(?:\/(?:issues|pull)\/\d+(?:#[\w-]+)?)?$/i,
);
export const statuses = [
  "LIKELY_AVAILABLE",
  "INTEREST_SHOWN",
  "POSSIBLY_IN_PROGRESS",
  "ASSIGNED",
  "LINKED_OPEN_PR",
  "BLOCKED",
  "UNKNOWN",
] as const;
export const levels = [
  "Beginner",
  "Intermediate",
  "Advanced",
  "Conflicting",
  "Unknown",
];
export const experience = [
  "First-time contributor",
  "Beginner",
  "Intermediate",
  "Experienced",
];
export const interests = [
  "Bug fixes",
  "Features",
  "Documentation",
  "Testing",
  "UI/UX",
  "Data Science",
  "Machine Learning",
  "Backend",
  "Frontend",
];
export const stages = [
  "Interested",
  "Researching",
  "Requested assignment",
  "Working",
  "PR submitted",
  "Completed",
  "Dropped",
];
export const tech = Object.keys(dictionary);
export const aliases = new Map(
  Object.entries(dictionary).flatMap(([name, aliases]) =>
    [name, ...aliases].map((x) => [x.toLowerCase(), name] as const),
  ),
);

export const label = (s: string) =>
  s[0] +
  s.slice(1).toLowerCase().replaceAll("_", " ").replace("open pr", "open PR");
export const contributionModes = [
  "IDEAS_WELCOME",
  "DISCUSS_FIRST",
  "EXISTING_ISSUES_ONLY",
  "UNKNOWN",
] as const;
const citation = z.object({
  source: str.max(180),
  url: str.url(),
  excerpt: str.max(240),
});
export const contribution = citation.extend({
  id: num,
  full: str,
  mode: z.enum(contributionModes),
  checked: time,
  expires: time,
  rule: num,
  confidence: z.enum(["reviewed", "explicit", "unverified"]),
  destination: str.url().optional(),
  instructions: str.max(400).optional(),
  conflict: citation.optional(),
});
const project = z.object({
  contribution: contribution.optional().catch(undefined),
  pushed: time.nullish().catch(undefined),
  category: str.max(60).optional().catch(undefined),
  inactiveReason: str.optional(),
  id: num,
  full: str,
  url: github,
  description: str,
  project: str,
  official: z.literal("https://www.swoc.in/projects").nullish(),
  source: str,
  guide: str
    .regex(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/blob\/[\w./%-]+$/)
    .optional(),
  skills: list,
  language: str,
  stack: list,
  scanned: time.nullish(),
  active: bool,
  response: z
    .object({
      observedAt: time.optional(),
      incomplete: num.optional(),
      missingAuthor: num.optional(),
      eligible: num,
      sampled: num,
      responded: num,
      minimum: num.min(10),
      start: str,
      end: str,
      rate: z.number().min(0).max(1).optional(),
      medianHours: z.number().nonnegative().optional(),
      latest: time.optional(),
    })
    .optional()
    .catch(undefined),
});
const issue = z.object({
  id: num,
  number: num,
  repo: num,
  title: str,
  url: github,
  description: str,
  truncated: bool.optional(),
  descriptionVersion: num.optional(),
  preview: str.optional(),
  skillSources: z.record(str, str).optional(),
  locked: bool.optional(),
  updated: time,
  created: time,
  activity: time,
  checked: time,
  verified: time.nullable(),
  complete: bool,
  stale: bool,
  prChecked: time.nullish(),
  withdrawn: num.optional(),
  teamReply: bool.optional(),
  competition: num.nullable(),
  unassigned: time.nullable(),
  labels: list,
  program: list,
  excluded: bool,
  instruction: z
    .string()
    .regex(/^https:\/\/github\.com\/[\w./%#-]+$/)
    .optional()
    .catch(undefined),
  assignees: list,
  comments: num,
  skills: list,
  skillLabels: list.optional(),
  difficulty: str,
  reason: str,
  status: z.enum(statuses),
  confidence: str,
  evidence: z.array(z.object({ kind: str, text: str, url: github, at: time })),
});
export const schema = z
  .object({
    version: z.literal(1),
    id: str,
    at: time,
    hours: num,
    prHours: num.optional(),
    issues: z.array(issue),
    repos: z.array(project),
    closed: z.record(str, time),
    coverage: z.object({
      discovered: num,
      scanned: num,
      indexed: num,
      checked: num,
      pending: num,
      failed: list,
      lastComplete: time.nullable(),
      warning: str,
      unavailable: list.optional(),
      run: z
        .object({
          id: str.regex(/^\d+$/),
          event: z.enum(["push", "schedule", "workflow_dispatch"]),
        })
        .optional(),
      reused: num.optional(),
      attempts: num.optional(),
      prRenewed: num.optional(),
      checkErrors: num.optional(),
      deferred: num.optional(),
      cooling: num.optional(),
      descriptionsPending: num.optional(),
      expired: num.optional(),
      assigned: num.optional(),
      partial: num.optional(),
      available: num.optional(),
      failuresByStage: z.record(z.string(), num).optional(),
      stale: num.optional(),
      stopReason: str.optional(),
      requests: num,
      stars: num.optional(),
    }),
  })
  .refine((d) => {
    const ids = new Set(d.repos.map((p) => p.id));
    return (
      ids.size === d.repos.length &&
      new Set(d.issues.map((i) => i.id)).size === d.issues.length &&
      d.issues.every((i) => ids.has(i.repo)) &&
      d.coverage.indexed === d.issues.length &&
      d.coverage.checked === d.issues.filter((i) => i.complete).length &&
      d.coverage.checked + d.coverage.pending === d.coverage.indexed
    );
  });
export type Issue = z.infer<typeof issue> & {
  liveClosed?: boolean;
  snapshotStatus?: string;
  snapshotVerified?: string | null;
};
export type Project = z.infer<typeof project>;
export type Data = z.infer<typeof schema>;
const prefs = z.object({
  skills: list,
  experience: z.enum(experience as [string, ...string[]]),
  interests: list,
  difficulty: str,
  uncertain: bool,
  prioritize: bool.optional().catch(false),
  learning: list.optional().catch([]),
  avoid: list.optional().catch([]),
  preferred: list.optional().catch([]),
  imported: list.optional().catch([]),
});
export type Profile = z.infer<typeof prefs>;
const local = z.object({
  simple: bool.optional().catch(false),
  draft: z
    .object({ profile: prefs, step: num.max(4), time: str })
    .optional()
    .catch(undefined),
  profile: prefs,
  light: bool,
  done: bool,
  bookmarks: z.record(str, z.object({ title: str, url: github })),
  tracker: z.record(
    str,
    z.object({ stage: str, note: str, title: str, url: github }),
  ),
  searches: z
    .array(
      z.object({
        name: str.min(1).max(64),
        query: str.max(5000),
        seen: z.array(num),
      }),
    )
    .max(12)
    .catch([]),
  alertsRead: time.nullable().catch(null),
  seen: z.object({ at: time, ids: z.record(str, str) }).nullable(),
});
export type Local = z.infer<typeof local>;
export const initial: Local = {
  profile: {
    skills: [],
    experience: "Beginner",
    difficulty: "Any",
    interests: [],
    uncertain: true,
  },
  light: false,
  done: false,
  bookmarks: {},
  tracker: {},
  searches: [],
  alertsRead: null,
  seen: null,
};
export const demo = import.meta.env.MODE === "demo";
export const key = demo ? "radar-demo" : "radar-v1";
export function restore() {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return initial;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      value = null;
    }
    const parsed = local.safeParse(value);
    if (parsed.success) return parsed.data;
    // Retain the original before the app writes recovered fields back.
    const recovery = key + "-recovery";
    if (!localStorage.getItem(recovery)) localStorage.setItem(recovery, raw);
    if (!value || typeof value !== "object") return initial;
    const result = { ...initial };
    for (const [name, validator] of Object.entries(local.shape)) {
      const field = validator.safeParse(Reflect.get(value, name));
      if (field.success && field.data !== undefined)
        Object.assign(result, { [name]: field.data });
    }
    return result;
  } catch {
    return initial;
  }
}
export async function load() {
  if (location.protocol === "file:") {
    const embedded = document.getElementById("local-snapshot")?.textContent;
    if (embedded) return schema.parse(JSON.parse(embedded));
  }
  if (import.meta.env.MODE === "demo")
    return schema.parse((await import("../tests/fixtures/demo")).demoFixture());
  const base = import.meta.env.BASE_URL + "data/";
  const get = async (path: string) => {
    const r = await fetch(base + path, {
      cache: path === "manifest.json" ? "no-cache" : "force-cache",
    });
    if (!r.ok) throw Error();
    return r.json();
  };
  const manifest = z
    .object({ version: z.literal(1), id: str.regex(/^[a-f0-9]{32}$/) })
    .parse(await get("manifest.json"));
  const result = schema.parse(await get("snapshots/" + manifest.id + ".json"));
  if (manifest.id !== result.id) throw Error();
  return result;
}
export const days = (t: string) =>
  Math.max(0, (Date.now() - Date.parse(t)) / 86400000);
export const ago = (t?: string | null) =>
  !t
    ? "Not checked"
    : days(t) >= 1
      ? Math.floor(days(t)) + "d ago"
      : days(t) >= 1 / 24
        ? Math.floor(days(t) * 24) + "h ago"
        : Math.floor(days(t) * 1440) + "m ago";
export function safe(i: Issue, hours: number, prHours = hours): Issue {
  if (i.locked && !i.assignees.length) i = { ...i, status: "BLOCKED" };
  if (i.assignees.length && i.status !== "ASSIGNED")
    i = { ...i, status: "ASSIGNED" };
  if (
    i.complete &&
    !i.stale &&
    i.verified &&
    (!i.prChecked || days(i.prChecked) * 24 < prHours) &&
    days(i.verified) * 24 < hours
  )
    return i;
  return {
    ...i,
    complete: false,
    competition: null,
    status: i.assignees.length
      ? "ASSIGNED"
      : i.status === "BLOCKED"
        ? "BLOCKED"
        : "UNKNOWN",
    confidence: "Low",
  };
}
export function changes(i: Issue, seen: Local["seen"]) {
  if (!seen) return "";
  const old = seen.ids[i.id];
  if (!old) return i.created > seen.at ? "Newly created" : "Newly indexed";
  if (i.stale || old === "pending") return "";
  if (!i.complete && !i.assignees.length && !i.unassigned) return "";
  if (i.unassigned && i.unassigned > seen.at && !i.assignees.length)
    return "Newly unassigned";
  return old !== i.status ? "Availability changed" : "";
}
