import { it, expect } from "vitest";
import { fixture } from "../fixtures/demo";
import { initial } from "../../src/data";
import { shortlist } from "../../src/guided";
import { scopeOf } from "../../src/fit";
import { rankIssue, scale } from "../../src/score";
const d = fixture(),
  p = d.repos[0],
  u = {
    ...initial.profile,
    skills: ["Python", "pandas"],
    experience: "First-time contributor",
    interests: ["Bug fixes"],
  };
const row = (
  title: string,
  skills: string[],
  id = 1,
  program: string[] = [],
) => {
  const i = { ...d.issues[0], id, title, description: title, skills, program };
  return { i, p, rank: rankIssue(i, p, u), change: "" };
};
const task = row("Fix pandas read_csv in parse.py", ["Python", "pandas"]);
const specialist = row(
  "Fix database transactions and authentication in App.java",
  ["Java"],
  2,
  ["SWoC"],
);
it("limits unrelated work despite a matching project and interest", () => {
  expect(specialist.rank.total).toBeLessThan(50);
  expect(task.rank.total).toBeGreaterThan(specialist.rank.total);
  expect(
    shortlist([specialist, task], u, "One to three hours").map((r) => r.i.id),
  ).toEqual([1]);
  expect(scale().caps.reduce((a, b) => a + b)).toBe(100);
  expect(task.rank.parts.reduce((a, b) => a + b)).toBe(task.rank.total);
});
it("keeps advanced scope separate from maintainer difficulty", () => {
  const i = row("Implement payment processing and database transactions", [
    "Python",
  ]);
  expect(i.i.difficulty).toBe("Beginner");
  expect(scopeOf(i.i).scope).toBe("Advanced scope");
  expect(shortlist([i], u, "Flexible")).toHaveLength(0);
  const doc = row("Update README about authentication", ["Documentation"]);
  expect(scopeOf(doc.i).scope).toBe("Highly suitable");
  expect(
    shortlist(
      [doc],
      { ...u, skills: [], interests: ["Documentation"] },
      "Flexible",
    ),
  ).toHaveLength(1);
});
it("requires consent for related tasks, respects time and exclusions", () => {
  const other = row("Fix ndarray handling in one file", ["NumPy"]);
  expect(shortlist([other], u, "Flexible")).toHaveLength(0);
  expect(
    shortlist([other], u, "Flexible", ["Related technologies"])[0]
      .relatedReason,
  ).toContain("NumPy");
  expect(
    shortlist([task], { ...u, avoid: ["pandas"] }, "Flexible"),
  ).toHaveLength(0);
  const long = row("Fix pandas. Time estimate: 5 hours", ["pandas"]);
  expect(shortlist([long], u, "One to three hours")).toHaveLength(0);
});
it("orders comparable labelled work before unconfirmed tasks", () => {
  const labelled = row(task.i.title, task.i.skills, 9, ["SWoC-7"]);
  expect(shortlist([task, labelled], u, "Flexible")[0].i.id).toBe(9);
  expect(shortlist([task, labelled], u, "Flexible", [], true)).toHaveLength(1);
});
it("rejects incidental Python in unrelated frontend and translation work", () => {
  const mixed = row("Build an onboarding interface for a Python SDK", [
    "Python",
    "Next.js",
    "Node.js",
  ]);
  const other = row("Add translation support", ["Python"]);
  other.i.labels = ["enhancement"];
  expect(shortlist([mixed, other], u, "Flexible")).toEqual([]);
  expect(
    shortlist([other], u, "Flexible", ["Other interests"])[0].relatedReason,
  ).toContain("interests");
});
it("treats incomplete and expired response samples as neutral", async () => {
  const { responseRate } = await import("../../src/Responses");
  const response = {
    sampled: 10,
    minimum: 10,
    eligible: 11,
    responded: 0,
    rate: 0,
    start: "2026-07-01",
    end: "2026-09-26",
    observedAt: new Date().toISOString(),
  };
  expect(responseRate({ ...p, response })).toBe(0);
  expect(
    responseRate({ ...p, response: { ...response, sampled: 9 } }),
  ).toBeUndefined();
  expect(
    responseRate({
      ...p,
      response: { ...response, observedAt: "2020-01-01T00:00:00Z" },
    }),
  ).toBeUndefined();
});
