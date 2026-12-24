import { createContext } from "react";
import type { Issue } from "./data";
import type { Verification } from "./verify";
import { browserLimits, flags } from "./features";
export const LiveSync = createContext<
  (id: number, result: Verification) => void
>(() => undefined);
export function overlay(i: Issue, v?: Verification): Issue {
  if (!flags.enableLiveVerification || !v) return i;
  if (v.status === "CLOSED")
    return {
      ...i,
      liveClosed: true,
      snapshotStatus: i.status,
      snapshotVerified: i.verified,
      status: "UNKNOWN",
      competition: null,
      complete: false,
      evidence: [],
      confidence: "Low",
    };
  const fresh = Date.now() - v.time < browserLimits.cacheMs;
  return {
    ...i,
    liveClosed: false,
    withdrawn: undefined,
    teamReply: undefined,
    status: fresh ? v.status : "UNKNOWN",
    title: v.title,
    assignees: v.assignees,
    comments: v.comments,
    labels: v.labels,
    program: v.program,
    excluded: v.excluded,
    locked: v.locked,
    updated: v.updated,
    verified: v.at,
    checked: v.at,
    complete: fresh && v.complete,
    stale: !fresh,
    evidence: fresh ? v.signals : [],
    competition:
      fresh && v.complete
        ? v.signals.filter((x) => ["work", "interest"].includes(x.kind)).length
        : null,
    confidence:
      !fresh || v.status === "UNKNOWN"
        ? "Low"
        : ["BLOCKED", "ASSIGNED", "LINKED_OPEN_PR"].includes(v.status)
          ? "High"
          : "Moderate",
    snapshotStatus: i.status,
    snapshotVerified: i.verified,
  };
}
