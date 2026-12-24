import { program } from "./program";
import { responseRate } from "./Responses";
import { competition } from "./competition";
import { flags } from "./features";
import { unavailable } from "./score";
import { z } from "zod";
import { blank, dates, inRange, sorts } from "./Filters";
import {
  aliases,
  days,
  interests,
  levels,
  statuses,
  tech,
  type Local,
} from "./data";
import type { Row } from "./issue";
export type Filter = typeof blank;
export type Result = Row & { text: string; categories: string[] };
const flag = z.boolean();
const querySchema = z
  .strictObject({
    crowd: z.enum([blank.crowd, "Low", "Moderate", "High", "Unknown"]),
    confidence: z.enum([blank.confidence, "High", "Moderate", "Low"]),
    verified: z.enum([
      blank.verified,
      "Past hour",
      "Past six hours",
      "Past day",
    ]),
    response: z.enum([
      blank.response,
      "Sufficient sample",
      "Observed replies",
      "Insufficient data",
    ]),
    q: z.string().max(500),
    quick: z.number().int().min(0).max(6),
    sort: z.enum(sorts),
    level: z.array(z.enum(levels)).max(5),
    status: z.array(z.enum(statuses)).max(7),
    skill: z.enum([blank.skill, ...tech]),
    kind: z.enum([blank.kind, ...interests]),
    repo: z.union([
      z.literal(blank.repo),
      z
        .string()
        .max(160)
        .regex(/^[\w.-]+\/[\w.-]+$/),
    ]),
    created: z.enum(dates),
    updated: z.enum(dates),
    mine: flag,
    swoc: flag,
    otherPrograms: flag,
    clear: flag,
    removed: flag,
    complete: flag,
    min: z.number().int().min(0).max(100),
  })
  .partial();
export function encode(f: Filter) {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(f).filter(
        ([key, v]) =>
          JSON.stringify(v) !== JSON.stringify(blank[key as keyof Filter]),
      ),
    ),
  );
}
export function decode(s: string): Filter | null {
  try {
    if (s.length > 5000) return null;
    return { ...blank, ...querySchema.parse(JSON.parse(s)) };
  } catch {
    return null;
  }
}
export function matching(rows: Result[], f: Filter, local: Local, page = 0) {
  const profile = local.profile,
    q = f.q.trim().toLowerCase(),
    querySkill = aliases.get(q);
  return rows.filter(({ i, p, rank, text, categories }) => {
    if (
      querySkill
        ? !i.skills.includes(querySkill) &&
          !p.skills.includes(querySkill) &&
          !(q.length >= 4 && text.includes(q) && q !== querySkill.toLowerCase())
        : /^#\d+$/.test(q)
          ? i.number !== Number(q.slice(1))
          : !text.includes(q)
    )
      return false;
    if (page === 2) return !!local.bookmarks[i.id];
    if (page === 3) return !!local.tracker[i.id];
    if (i.liveClosed) return false;
    if (
      !f.otherPrograms &&
      f.quick !== 6 &&
      program(i).kind === "OTHER_PROGRAM"
    )
      return false;
    if (
      !f.status.length &&
      f.quick !== 6 &&
      ((flags.enableRecommendationV2 && (!p.active || unavailable(i))) ||
        (flags.enableProfilePersonalization &&
          i.skills.some((t) => profile.avoid?.includes(t))))
    )
      return false;
    if (flags.enableAdvancedFilters) {
      if (
        flags.enableCompetitionIntelligence &&
        f.crowd !== blank.crowd &&
        competition(i).grade !== f.crowd
      )
        return false;
      if (f.confidence !== blank.confidence && i.confidence !== f.confidence)
        return false;
      if (
        f.verified !== blank.verified &&
        (!i.complete ||
          !i.verified ||
          days(i.verified) * 24 >
            (
              { "Past hour": 1, "Past six hours": 6, "Past day": 24 } as Record<
                string,
                number
              >
            )[f.verified])
      )
        return false;
      if (flags.enableMaintainerInsights && f.response !== blank.response) {
        const rate = responseRate(p);
        if (
          f.response === "Insufficient data"
            ? rate !== undefined
            : rate === undefined ||
              (f.response === "Observed replies" && rate <= 0)
        )
          return false;
      }
    }
    const removed =
      (f.quick === 5 || f.removed) &&
      !!i.unassigned &&
      !i.stale &&
      !i.assignees.length &&
      days(i.unassigned) < 7;
    if (
      (f.quick === 1 && i.difficulty !== "Beginner") ||
      (f.quick === 2 && i.status !== "LIKELY_AVAILABLE") ||
      (f.quick === 3 && days(i.created) >= 1) ||
      (f.quick === 4 && !categories.includes("Documentation")) ||
      (f.quick === 5 && !removed) ||
      (f.quick === 6 && !local.bookmarks[i.id])
    )
      return false;
    if (
      f.status.length
        ? !f.status.includes(i.status)
        : f.quick !== 6 &&
          !statuses.slice(0, 2).includes(i.status) &&
          !(profile.uncertain && i.status === "UNKNOWN")
    )
      return false;
    return (
      (!f.level.length || f.level.includes(i.difficulty)) &&
      (!f.mine ||
        [...i.skills, ...p.skills].some((s) => profile.skills.includes(s))) &&
      (!f.swoc || (program(i).labelled && program(i).eligible)) &&
      (!f.clear || i.competition === 0) &&
      (!f.removed || removed) &&
      (!f.complete || i.complete) &&
      rank.total >= f.min &&
      (!f.repo.startsWith("All ") ? f.repo === p.full : true) &&
      (f.skill === blank.skill ||
        [...p.skills, ...i.skills].includes(f.skill)) &&
      (f.kind === blank.kind || categories.includes(f.kind)) &&
      inRange(i.created, f.created) &&
      inRange(i.updated, f.updated)
    );
  });
}
export function unassigned(r: Row) {
  const i = r.i;
  return (
    !i.stale && !!i.unassigned && !i.assignees.length && days(i.unassigned) < 7
  );
}
export function daily(rows: Row[], at: string, avoid: string[] = []) {
  const start = new Date(at);
  start.setHours(0, 0, 0, 0);
  const recent = (r: Row) =>
    [r.i.activity, r.i.created, r.i.unassigned].some(
      (t) => t && Date.parse(t) >= start.getTime(),
    );
  const sorted = rows
    .filter(
      (r) =>
        r.i.complete &&
        program(r.i).eligible &&
        !unavailable(r.i) &&
        r.i.status === "LIKELY_AVAILABLE" &&
        (!flags.enableProfilePersonalization ||
          !r.i.skills.some((s) => avoid.includes(s))),
    )
    .sort(
      (a, b) =>
        Number(b.rank.parts[0] > 0) - Number(a.rank.parts[0] > 0) ||
        Number(recent(b)) - Number(recent(a)) ||
        b.rank.total - a.rank.total ||
        b.i.activity.localeCompare(a.i.activity) ||
        a.i.id - b.i.id,
    );
  const projects = new Set<number>();
  return sorted
    .filter((r) => {
      if (projects.has(r.p.id)) return false;
      projects.add(r.p.id);
      return true;
    })
    .slice(0, 10);
}
