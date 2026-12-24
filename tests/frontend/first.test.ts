import { it, expect } from "vitest";
import { fixture } from "../fixtures/demo";
import { initial } from "../../src/data";
import { score } from "../../src/score";
import { shortlist } from "../../src/FirstIssue";
it("does not fill a shortlist with blocked, active or unrelated tasks", () => {
  const d = fixture();
  const rows = d.issues.map((i) => ({
    i,
    p: d.repos[i.repo],
    rank: score(i, d.repos[i.repo], initial.profile),
    change: "",
  }));
  const list = shortlist(
    rows,
    { ...initial.profile, skills: ["Python"] },
    "Flexible",
  );
  expect(list.map((r) => r.i.id)).toEqual([100, 108]);
  expect(
    shortlist(rows, { ...initial.profile, skills: ["C++"] }, "Flexible"),
  ).toEqual([]);
});
