import { readFileSync } from "node:fs";
import { initial, experience, type Data } from "../src/data";
import { shortlist, shortlistV2 } from "../src/guided";
import { fit } from "../src/fit";
import { recommend, unavailable } from "../src/score";
const d: Data = JSON.parse(readFileSync(process.argv[2], "utf8"));
Date.now = () => Date.parse(d.at);
const profiles: [string[], number, string][] = [
  [["Python", "pandas", "NumPy"], 0, "Bug fixes"],
  [["React", "TypeScript", "CSS"], 1, "Frontend"],
  [["Documentation", "Git"], 0, "Documentation"],
  [["Java", "Spring Boot"], 2, "Backend"],
  [["Python", "Machine Learning"], 1, "Data Science"],
  [[], 0, "Documentation"],
  [["Python", "pandas"], 0, "Bug fixes"],
];
const repos = new Map(d.repos.map((p) => [p.id, p]));
for (const [k, [skills, level, interest]] of profiles.entries()) {
  const u = {
    ...initial.profile,
    skills,
    experience: experience[level],
    interests: [interest],
  };
  const time = k === 0 || k === 6 ? "One to three hours" : "Flexible";
  const rows = d.issues.map((i) => {
    const p = repos.get(i.repo)!;
    return { i, p, rank: recommend(i, p, u), change: "" };
  });
  for (const [v, pool] of [
    shortlistV2(rows, u, time, Infinity),
    shortlist(rows, u, time, [], false, Infinity),
  ].entries()) {
    const top = pool.slice(0, 5);
    const metrics = top.map(({ i, p }) => {
      const m = fit(i, p, u);
      const direct = skills.some((s) => m.direct.includes(s));
      const related = !direct && !!(m.project.length || m.related.length);
      return [
        direct,
        related,
        !direct && !related,
        ["Suitable", "Highly suitable"].includes(m.scope.scope),
        i.program.length > 0,
        i.complete,
        unavailable(i) || m.incompatible || m.scope.scope === "Advanced scope",
        m.documentation,
      ];
    });
    console.log(
      "ABCDEFG"[k],
      v ? "2.1" : "2",
      pool.length,
      top.length,
      new Set(top.map((r) => r.p.id)).size,
      ...(metrics[0] || []).map(
        (_, n) => metrics.filter((row) => row[n]).length,
      ),
    );
    if (k === 6 || process.env.TITLES)
      for (const { i, p } of top)
        console.log(
          p.full,
          i.number,
          i.title.slice(0, 95),
          i.skills.join(","),
          fit(i, p, u).scope.scope,
        );
  }
}
