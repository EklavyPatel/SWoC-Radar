import type { Issue } from "./data";
export function competition(i: Issue) {
  const total = i.competition;
  const signals = i.evidence.filter((e) =>
    ["work", "interest", "linked", "mention"].includes(e.kind),
  );
  const work = signals.filter((e) => e.kind === "work").length;
  const pulls = signals.filter(
    (e) => e.kind === "linked" || e.kind === "mention",
  ).length;
  const recent = signals
    .map((e) => e.at)
    .sort()
    .at(-1);
  const grade =
    !i.complete ||
    i.stale ||
    total === null ||
    i.status === "UNKNOWN" ||
    i.assignees.length ||
    i.status === "BLOCKED"
      ? "Unknown"
      : work ||
          total >= 3 ||
          i.status === "LINKED_OPEN_PR" ||
          i.status === "POSSIBLY_IN_PROGRESS"
        ? "High"
        : total || i.status === "INTEREST_SHOWN"
          ? "Moderate"
          : "Low";
  return { grade, work, pulls, recent };
}
