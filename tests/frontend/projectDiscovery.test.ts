import { expect, it } from "vitest";
import { fixture, demoFixture } from "../fixtures/demo";
import { initial, schema, type Project } from "../../src/data";
import { preference, repositoryLink } from "../../src/contribution";
import {
  discoverProjects,
  projectView,
  recommendProject,
  defaults,
  worthExploring,
} from "../../src/projectDiscovery";

const { repos, issues } = fixture();
const full = "praveenscience/One-File-Tools";
const invited = {
  ...repos[0],
  id: 1275826338,
  full,
  url: "https://github.com/" + full,
};
const now = Date.parse("2026-12-28T00:00:00Z");
const profile = { ...initial.profile, skills: ["Python", "pandas"] };
const row = (p: Project, n = 0) =>
  recommendProject(p, profile, issues.slice(0, n), now, "2026-12-28");
it("keeps zero-issue projects discoverable without inferring permission", () => {
  const rows = [row(invited), row(repos[0])];
  expect(discoverProjects(rows, "all", defaults, false)).toHaveLength(2);
  expect(discoverProjects(rows, "ideas", defaults, false)).toEqual([rows[0]]);
  expect(rows[0].destination).toContain("new-tool-idea.yml");
  expect(rows[1].mode).toBe("UNKNOWN");
  expect(schema.parse(fixture()).repos[0].contribution).toBeUndefined();
});
it("checks the exact repository, status, review expiry and evidence links", () => {
  for (const p of [
    { ...invited, active: false },
    { ...invited, id: 1 },
    { ...invited, url: repos[1].url },
    { ...invited, full: "a/b" },
  ])
    expect(row(p).destination).toBeUndefined();
  expect(
    row({ ...invited, full: full.toLowerCase() }).destination,
  ).toBeTruthy();
  expect(preference(invited, now, true).mode).toBe("UNKNOWN");
  expect(preference(invited, now + 32 * 86400000)).toMatchObject({
    mode: "UNKNOWN",
    stale: true,
    destination: undefined,
  });
  expect(
    repositoryLink(invited, invited.url + "/../other/issues/new"),
  ).toBeUndefined();
  expect(repositoryLink(invited, "javascript:alert()")).toBeUndefined();
  const newer = {
    ...row(invited).evidence!,
    checked: "2026-12-27T18:00:00Z",
    mode: "DISCUSS_FIRST" as const,
  };
  expect(row({ ...invited, contribution: newer })).toMatchObject({
    mode: "DISCUSS_FIRST",
    destination: undefined,
  });
});
it("excludes unscanned, inactive and busy projects from the small inventory view", () => {
  const rows = [
    row(repos[0]),
    row(repos[1], 4),
    row({ ...repos[2], scanned: null }),
    row({ ...repos[3], active: false }),
  ];
  expect(discoverProjects(rows, "few", defaults, false)).toEqual([rows[0]]);
  expect(worthExploring(rows, false)).toEqual([rows[0]]);
});
it("combines filters and ranks skill matches independently of issue volume", () => {
  const a = row(repos[0]),
    b = row({ ...repos[1], skills: ["Python"] }, 10);
  expect(
    discoverProjects([b, a, row(repos[2])], "skills", defaults, true),
  ).toEqual([a, b]);
  expect(a.matched).toEqual(["Python", "pandas"]);
  expect(
    discoverProjects(
      [b, a],
      "all",
      {
        ...defaults,
        language: "Python",
        technology: "pandas",
        q: "garden",
        preference: "Guidelines not verified",
      },
      false,
    ),
  ).toEqual([a]);
  const items = schema.parse(demoFixture()).repos.map((p) => row(p));
  expect(worthExploring(items, false)).toEqual(worthExploring(items, false));
  expect(discoverProjects(items, "skills", defaults, false)).toHaveLength(
    items.length,
  );
});
it("recognizes shared views and ignores unknown query values", () => {
  expect(projectView("?view=ideas")).toBe("ideas");
  expect(projectView("?view=constructor")).toBe("all");
});
it("honors imported skills, canonical aliases, learning and exclusions", () => {
  const p = { ...repos[1], stack: ["React.js", "react", "Node JS", "node.js"] };
  const r = recommendProject(
    p,
    {
      ...initial.profile,
      skills: ["React"],
      imported: ["React"],
      learning: ["Node.js"],
    },
    [],
    now,
    "today",
  );
  expect(r.tags).toEqual(["TypeScript", "React", "Node.js"]);
  expect(r.learning).toEqual(["Node.js"]);
  expect(r.matched).toEqual(["React"]);
  expect(
    recommendProject(
      p,
      { ...initial.profile, skills: ["React"], avoid: ["Node.js"] },
      [],
      now,
      "today",
    ).suitable,
  ).toBe(false);
});
