import entries from "../config/contribution_preferences.json";
import { contribution, type Project } from "./data";

export const labels = {
  IDEAS_WELCOME: "Ideas welcome",
  DISCUSS_FIRST: "Discuss first",
  EXISTING_ISSUES_ONLY: "Existing issues only",
  UNKNOWN: "Guidelines not verified",
};
export type Mode = keyof typeof labels;
const reviewed = new Map(
  entries.map((entry) => [entry.id, contribution.parse(entry)]),
);
export function repositoryLink(p: Project, href?: string) {
  if (
    !href ||
    !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/i.test(p.url) ||
    p.url.toLowerCase() !== "https://github.com/" + p.full.toLowerCase()
  )
    return;
  try {
    const u = new URL(href);
    if (
      u.origin === "https://github.com" &&
      !u.username &&
      !u.password &&
      (u.pathname + "/")
        .toLowerCase()
        .startsWith("/" + p.full.toLowerCase() + "/")
    )
      return u.href;
  } catch {
    return;
  }
}
export function preference(p: Project, now = Date.now(), unavailable = false) {
  const review = reviewed.get(p.id);
  const e =
    p.contribution && (!review || p.contribution.checked >= review.checked)
      ? p.contribution
      : review;
  const valid =
    e &&
    p.id === e.id &&
    p.full.toLowerCase() === e.full.toLowerCase() &&
    repositoryLink(p, e.url) &&
    (!e.conflict || repositoryLink(p, e.conflict.url))
      ? e
      : undefined;
  const stale =
    !!valid &&
    (Date.parse(valid.expires) <= now ||
      Date.parse(valid.checked) > now ||
      valid.rule !== 1);
  const mode: Mode =
    valid &&
    valid.excerpt &&
    !valid.conflict &&
    !stale &&
    p.active &&
    !unavailable &&
    valid.confidence !== "unverified"
      ? valid.mode
      : "UNKNOWN";
  const target =
    valid?.confidence === "reviewed" &&
    valid.destination === review?.destination &&
    mode === review?.mode
      ? repositoryLink(p, valid.destination)
      : undefined;
  const destination =
    target && (mode === "IDEAS_WELCOME" || mode === "DISCUSS_FIRST")
      ? target
      : undefined;
  return { mode, evidence: valid, stale, destination };
}
