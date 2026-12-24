import { z } from "zod";
import spec from "../config/availability-v1.json";
import labels from "../config/label_mappings.json";
import settings from "../config/settings.json";
import { github, problem, type PublicClient } from "./github";
import { browserLimits } from "./features";
import type { Issue } from "./data";

const time = z.iso.datetime(),
  text = z.string(),
  user = z.object({ login: text, type: text });
const current = z.object({
  id: z.number(),
  number: z.number(),
  state: z.enum(["open", "closed"]),
  locked: z.boolean(),
  html_url: text,
  comments: z.number().int().nonnegative(),
  assignees: z.array(user),
  labels: z.array(z.object({ name: text })),
  updated_at: time,
  title: text,
  body: text.nullish(),
  pull_request: z.never().optional(),
});
const comment = z.object({
  id: z.number(),
  user: user.nullable(),
  body: text,
  created_at: time,
  updated_at: time,
  author_association: text,
  html_url: text,
  performed_via_github_app: z.unknown().optional(),
});
const timeline = z.object({
  event: text,
  created_at: time.nullish(),
  assignee: z.object({ login: text }).nullish(),
  source: z
    .object({
      issue: z
        .object({ html_url: text, pull_request: z.unknown().optional() })
        .optional(),
    })
    .nullish(),
});
const pr = z.object({
  state: z.enum(["open", "closed"]),
  merged: z.boolean(),
  draft: z.boolean().optional(),
  body: text.nullish(),
  html_url: text,
  base: z.object({ repo: z.object({ private: z.literal(false) }) }),
});
type Kind = keyof typeof spec.messages;
type Evidence = { kind: Kind; url: string; at: string; text: string };
export type Verification = {
  at: string;
  time: number;
  status: Issue["status"] | "CLOSED";
  checks: string[];
  error?: string;
  signals: Evidence[];
  title: string;
  assignees: string[];
  body: string;
  updated: string;
  labels: string[];
  comments: number;
  locked: boolean;
  complete: boolean;
  program: string[];
  excluded: boolean;
};
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export function cleanClaim(s: string) {
  return s
    .replace(/^\s*(```|~~~)[\s\S]*?(?:^\s*\1|(?![\s\S]))|<!--[\s\S]*?-->/gm, "")
    .replace(/`[^`]*`/g, "")
    .split("\n")
    .filter((l) => !/^\s*(?:>|example|e\.g\.|sample|for example)/i.test(l))
    .join("\n")
    .toLowerCase()
    .replaceAll("’", "'")
    .trim();
}
export function claims(
  rows: z.infer<typeof comment>[],
  since: string,
  now: number,
) {
  const active = new Map<string, Evidence>();
  let instruction: Evidence | undefined;
  for (const c of [...rows].sort((a, b) =>
    a.updated_at.localeCompare(b.updated_at),
  )) {
    const login = c.user?.login;
    if (
      !login ||
      c.user?.type === "Bot" ||
      login.endsWith("[bot]") ||
      c.performed_via_github_app ||
      c.updated_at <= since
    )
      continue;
    const signal = (kind: Kind) => ({
      kind,
      url: c.html_url,
      at: c.updated_at,
      text: spec.messages[kind],
    });
    for (const part of cleanClaim(c.body).split(/(?<=[.?!])\s+|\n+/)) {
      const line = part.trim(),
        has = (
          key: "work" | "interest" | "withdraw" | "negate" | "stop" | "release",
        ) => new RegExp(spec[key], "m").test(line);
      if (has("withdraw") && !/\b(?:do not|don.t) unassign/.test(line)) {
        active.delete(login);
        continue;
      }
      if (has("negate")) continue;
      if (spec.team.includes(c.author_association)) {
        if (has("stop")) {
          instruction = signal("hold");
          continue;
        }
        if (has("release")) {
          instruction = signal("release");
          active.clear();
          continue;
        }
      }
      const kind =
        has("work") && !line.includes("?")
          ? "work"
          : has("interest")
            ? "interest"
            : null;
      if (
        kind &&
        (now - Date.parse(c.updated_at)) / 86400000 <=
          (kind === "work" ? settings.workDays : settings.interestDays) &&
        (kind === "work" || !active.has(login))
      )
        active.set(login, signal(kind));
    }
  }
  return [...active.values(), ...(instruction ? [instruction] : [])];
}
export function classify(
  flags: Kind[],
  complete: boolean,
): Verification["status"] {
  if (flags.includes("assigned")) return "ASSIGNED";
  if (flags.includes("blocked") || flags.includes("hold")) return "BLOCKED";
  if (flags.includes("linked")) return "LINKED_OPEN_PR";
  if (!complete || flags.includes("merged")) return "UNKNOWN";
  if (flags.some((x) => ["work_label", "work", "mention"].includes(x)))
    return "POSSIBLY_IN_PROGRESS";
  return flags.includes("interest") ? "INTEREST_SHOWN" : "LIKELY_AVAILABLE";
}
const project = /^[a-z\d-]+\/[\w.-]+$/i;
export async function verify(
  i: Issue,
  full: string,
  signal: AbortSignal,
  client: PublicClient = github,
): Promise<Verification> {
  const url = "https://github.com/" + full + "/issues/" + i.number;
  if (
    !project.test(full) ||
    i.url !== url ||
    !Number.isSafeInteger(i.number) ||
    i.number < 1
  )
    throw Error("Invalid GitHub issue.");
  const path = "/repos/" + full + "/issues/" + i.number,
    now = Date.now(),
    at = new Date(now).toISOString();
  let requests = 0;
  async function read(endpoint: string) {
    if (++requests > 9) throw Error("Verification budget reached.");
    const r = await client.get(endpoint, signal, true);
    if (r.at < now - 1000) throw Error("Fresh data unavailable.");
    return r;
  }
  async function pages<T>(route: string, schema: z.ZodType<T>) {
    const output: T[] = [];
    for (let page = 1; page <= 3; page++) {
      const reply = await read(
        path + "/" + route + "?per_page=100&page=" + page,
      );
      const rows = z.array(schema).max(100).parse(reply.body);
      output.push(...rows);
      if (!reply.next && rows.length < 100) return output;
    }
    throw Error("Incomplete pagination.");
  }
  const raw = current.parse((await read(path)).body);
  if (raw.id !== i.id || raw.html_url !== url || raw.number !== i.number)
    throw Error("Issue moved or changed identity. Open GitHub.");
  const names = raw.labels.map((l) => l.name),
    assignees = raw.assignees.map((u) => u.login);
  const rules = labels.projectPrograms as Record<string, string[]>;
  const excluded = names.some((n) => labels.excluded.includes(norm(n)));
  const result: Verification = {
    status: "UNKNOWN",
    at,
    time: now,
    signals: [],
    checks: ["Issue, labels and assignments"],
    complete: false,
    title: raw.title,
    updated: raw.updated_at,
    body: raw.body || "",
    labels: names,
    assignees,
    comments: raw.comments,
    locked: raw.locked,
    program: names.filter((n) =>
      [...labels.program, ...(rules[full] || [])].map(norm).includes(norm(n)),
    ),
    excluded,
  };
  function add(kind: Kind, link = url, date = at, draft = false) {
    result.signals.push({
      kind,
      url: link,
      at: date,
      text: spec.messages[kind] + (draft ? " (draft)" : ""),
    });
  }
  if (raw.state === "closed") {
    result.status = "CLOSED";
    return result;
  }
  if (assignees.length) add("assigned");
  if (
    raw.locked ||
    excluded ||
    names.some((n) => labels.blocked.includes(norm(n)))
  )
    add("blocked");
  if (names.some((n) => labels.work.includes(norm(n)))) add("work_label");
  try {
    const discussion = raw.comments ? await pages("comments", comment) : [];
    if (
      discussion.length !== raw.comments ||
      new Set(discussion.map((c) => c.id)).size !== raw.comments ||
      discussion.some((c) => !c.html_url.startsWith(url + "#issuecomment-"))
    )
      throw Error("Incomplete comments.");
    result.checks.push("Discussion");
    const events = await pages("timeline", timeline);
    const linked = new Set<string>();
    let since = "";
    const assigned = new Map<string, boolean>();
    for (const e of events) {
      if (e.event === "reopened") {
        if (!e.created_at) throw Error("Incomplete reopening.");
        if (e.created_at > since) since = e.created_at;
      }
      if (["assigned", "unassigned"].includes(e.event)) {
        if (!e.assignee?.login || !e.created_at)
          throw Error("Incomplete assignment history.");
        assigned.set(e.assignee.login, e.event === "assigned");
        if (e.event === "unassigned" && !assignees.length)
          add("unassigned", url, e.created_at);
      }
      if (e.event === "cross-referenced") {
        const ref = e.source?.issue;
        if (!ref) throw Error("Unknown timeline reference.");
        if ("pull_request" in ref) linked.add(ref.html_url);
        else if (
          !/^https:\/\/github\.com\/[a-z\d-]+\/[\w.-]+\/issues\/[1-9]\d*$/i.test(
            ref.html_url,
          )
        )
          throw Error("Ambiguous timeline reference.");
      }
    }
    for (const [login, present] of assigned)
      if (assignees.includes(login) !== present)
        throw Error("Assignments changed during verification.");
    if (events.filter((e) => e.event === "commented").length !== raw.comments)
      throw Error("Timeline and discussion disagree.");
    result.checks.push("Timeline");
    result.signals.push(...claims(discussion, since, now));
    for (const link of linked) {
      const m =
        /^https:\/\/github\.com\/([a-z\d-]+\/[\w.-]+)\/pull\/(\d+)$/i.exec(
          link,
        );
      if (!m) throw Error("Unverifiable PR reference.");
      const pull = pr.parse(
        (await read("/repos/" + m[1] + "/pulls/" + m[2])).body,
      );
      if (pull.html_url !== link) throw Error("PR identity changed.");
      const repo = full.replaceAll(".", "\\.");
      const re = new RegExp(
        spec.closing +
          "(?:" +
          repo +
          "#|https://github\\.com/" +
          repo +
          "/issues/" +
          (full.toLowerCase() === m[1].toLowerCase() ? "|#" : "") +
          ")" +
          i.number +
          "\\b",
        "im",
      );
      add(
        pull.state === "closed"
          ? pull.merged
            ? "merged"
            : "closed"
          : re.test(cleanClaim(pull.body || ""))
            ? "linked"
            : "mention",
        link,
        at,
        pull.draft,
      );
    }
    result.checks.push("PR references");
    result.complete = true;
  } catch (e) {
    signal.throwIfAborted();
    result.error = problem(e);
    add("missing");
  }
  result.status = classify(
    result.signals.map((s) => s.kind),
    result.complete,
  );
  if (result.status === "LIKELY_AVAILABLE") add("clear");
  return result;
}
const saved = new Map<number, Verification>();
const jobs = new Map<number, Promise<Verification>>();
export function cached(id: number) {
  const result = saved.get(id);
  return result && Date.now() - result.time < browserLimits.cacheMs
    ? result
    : undefined;
}
export function check(i: Issue, repo: string, signal: AbortSignal) {
  const found = cached(i.id);
  if (found) return Promise.resolve(found);
  const request = jobs.get(i.id);
  if (request) return request;
  const pending = verify(i, repo, signal)
    .then((r) => {
      saved.set(i.id, r);
      return r;
    })
    .finally(() => jobs.delete(i.id));
  jobs.set(i.id, pending);
  return pending;
}
