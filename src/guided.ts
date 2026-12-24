import { program, programBadge } from "./program";
import { type Profile, experience } from "./data";
import { type Row } from "./issue";
import { competition } from "./competition";
import {
  recommend,
  rankIssue,
  currentModel,
  types,
  unavailable,
} from "./score";
import { flags } from "./features";
import { fit } from "./fit";
export const timeOptions = [
  "Less than one hour",
  "One to three hours",
  "Half a day",
  "Multiple days",
  "Flexible",
];
export function shortlistV2(
  rows: Row[],
  profile: Profile,
  time: string,
  limit = 5,
) {
  const items = rows
    .filter(
      ({ i }) =>
        !i.liveClosed &&
        !i.locked &&
        program(i).eligible &&
        !i.assignees.length &&
        i.status === "LIKELY_AVAILABLE" &&
        i.difficulty === "Beginner" &&
        i.complete &&
        competition(i).grade === "Low" &&
        (!flags.enableProfilePersonalization ||
          !i.skills.some((t) => profile.avoid?.includes(t))),
    )
    .map((r) => {
      const rank = recommend(r.i, r.p, profile);
      const explicit = r.i.description.match(
        /(?:estimated (?:time|effort)|time estimate)\s*[:=-]\s*(\d+)\s*(minutes?|hours?|days?)/i,
      );
      const hours = explicit
        ? Number(explicit[1]) *
          (/^m/i.test(explicit[2]) ? 1 / 60 : /^d/i.test(explicit[2]) ? 24 : 1)
        : null;
      const fits =
        hours !== null &&
        hours <= [1, 3, 5, Infinity, -1][timeOptions.indexOf(time)];
      const order =
        rank.total +
        Number(!!r.p.guide) * 2 +
        Number(!!r.i.program.length) * 3 +
        Number(fits) * 2;
      return { ...r, rank, order, fits };
    })
    .filter(
      (r) =>
        r.rank.specific.length ||
        r.rank.general.length ||
        (flags.enableProfilePersonalization &&
          r.i.skills.some((s) => profile.learning?.includes(s))) ||
        (!profile.skills.length &&
          !profile.interests.length &&
          (!flags.enableProfilePersonalization || !profile.learning?.length)),
    )
    .sort(
      (a, b) =>
        b.order - a.order ||
        (b.i.verified || "").localeCompare(a.i.verified || "") ||
        a.i.id - b.i.id,
    );
  const seen = new Set<number>();
  const preferred = items.filter(({ p }) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const selected = new Set(preferred);
  return [...preferred, ...items.filter((r) => !selected.has(r))].slice(
    0,
    limit,
  );
}

export function shortlist(
  rows: Row[],
  profile: Profile,
  time: string,
  extra: string[] = [],
  onlyLabelled = false,
  limit = 5,
) {
  if (!currentModel())
    return shortlistV2(rows, profile, time).map((r) => ({
      ...r,
      relatedReason: "",
      explanation: r.rank.specific.join(", ") + " · " + r.i.reason,
    }));
  const first = profile.experience === experience[0];
  const max =
    [1, 3, 5, Infinity, Infinity][timeOptions.indexOf(time)] ?? Infinity;
  const options = rows
    .flatMap((r) => {
      const { i, p } = r;
      if (
        !program(i).eligible ||
        !p.active ||
        unavailable(i) ||
        i.status !== "LIKELY_AVAILABLE" ||
        !i.complete ||
        i.stale ||
        !i.verified ||
        competition(i).grade !== "Low" ||
        i.difficulty !== "Beginner" ||
        (flags.enableProfilePersonalization &&
          i.skills.some((s) => profile.avoid?.includes(s))) ||
        (onlyLabelled && !program(i).labelled)
      )
        return [];
      const m = fit(i, p, profile);
      const scope = m.scope;
      if (
        scope.scope === "Advanced scope" ||
        scope.scope === "Unknown" ||
        m.incompatible ||
        (scope.hours !== null &&
          (scope.hours > max || (max === 1 && scope.hours >= 1)))
      )
        return [];
      const reasons: string[] = [];
      const categories = types(i);
      const bugContext =
        /\b(?:bugs?|defects?|incorrect|failure|fails?|unexpected|crash|regression)\b/i.test(
          i.description,
        );
      const backend =
        profile.interests.includes("Backend") &&
        /\b(endpoint|controller|repository test|database|server|backend)\b/i.test(
          i.title + " " + i.description,
        );
      const analytics =
        profile.interests.includes("Data Science") &&
        /\b(pandas|numpy|dataset|dataframe|data analysis|visualization|data science)\b/i.test(
          i.title + " " + i.description,
        );
      const interest =
        backend ||
        analytics ||
        categories.some((t) => profile.interests.includes(t)) ||
        (profile.interests.includes("Bug fixes") && bugContext);
      if (
        !interest &&
        profile.interests.length &&
        !m.documentation &&
        !scope.docs &&
        !(extra.includes("Related technologies") && !m.direct.length)
      ) {
        if (!extra.includes("Other interests")) return [];
        reasons.push("Outside your selected contribution interests");
      }
      if (scope.scope === "Requires familiarity" && (first || max <= 3)) {
        if (!extra.includes("Higher complexity")) return [];
        reasons.push("Requires familiarity with " + scope.reason);
      }
      if (!m.direct.length) {
        if (scope.docs && extra.includes("Documentation tasks"))
          reasons.push("Documentation outside your selected skills");
        else if (
          extra.includes("Related technologies") &&
          (m.related.length ||
            m.learning.length ||
            (!m.missing.length && m.project.length))
        )
          reasons.push(
            m.related.length
              ? "Related technology · " + m.related.join(", ")
              : m.learning.length
                ? "Learning interest · " + m.learning.join(", ")
                : "Project-level match only · " + m.project.join(", "),
          );
        else return [];
      }
      if (
        scope.docs &&
        !m.documentation &&
        !extra.includes("Documentation tasks")
      )
        return [];
      const rank = rankIssue(i, p, profile);
      const direct = m.direct.map(
        (t) =>
          t +
          " (" +
          (i.skillSources?.[t] ??
            (i.skillLabels?.includes(t) ? "label" : "issue text")) +
          ")",
      );
      const other = i.skills.filter(
        (s) => !m.direct.includes(s) && s !== "Documentation",
      );
      const info = [
        direct.length ? "Matches " + direct.join(", ") : "",
        other.length ? "Also mentions " + other.join(", ") : "",

        m.missing.length ? "May require learning " + m.missing.join(", ") : "",
        i.reason,
        "Estimated scope · " +
          scope.scope +
          " · " +
          scope.reason +
          " (" +
          scope.confidence +
          " confidence)",
        "Complete checks with low competition and no detected claims",
        i.program.length
          ? "SWoC label · " + i.program.join(", ")
          : programBadge(i),
        scope.estimate ?? "Time estimate unavailable.",
      ]
        .filter(Boolean)
        .join(" · ");

      const order =
        rank.total +
        (program(i).supported && !i.program.length ? 10 : 0) +
        Number(interest) * 4 +
        Number(!!p.guide) * 2 +
        Number(scope.hours !== null && max !== Infinity) * 2 +
        Number(scope.scope === "Highly suitable" && max <= 3) * 3;
      return [
        {
          ...r,
          rank,
          order,
          relatedReason: reasons.join(". "),
          explanation: info,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(!!a.relatedReason) - Number(!!b.relatedReason) ||
        b.order - a.order ||
        (b.i.verified || "").localeCompare(a.i.verified || "") ||
        a.i.id - b.i.id,
    );
  const result: typeof options = [];
  const seen = new Set<number>();
  while (options.length && result.length < limit) {
    const top = options[0];
    const idx = options.findIndex(
      (r) =>
        !!r.relatedReason === !!top.relatedReason &&
        !seen.has(r.p.id) &&
        top.order - r.order <= 5,
    );
    const chosen = options.splice(idx < 0 ? 0 : idx, 1)[0];
    result.push(chosen);
    seen.add(chosen.p.id);
  }
  return result;
}
