import { it, expect } from "vitest";
import { blank } from "../../src/Filters";
import { fixture } from "../fixtures/demo";
import { daily, encode, decode, unassigned } from "../../src/discovery";
import { initial, schema } from "../../src/data";
import { score } from "../../src/score";
it("shares only supported filter fields", () => {
  const f = {
    ...blank,
    q: "C++ & #128",
    level: ["Beginner"],
    status: ["LIKELY_AVAILABLE"],
    swoc: true,
    sort: "Recently updated",
  };
  expect(decode(encode(f))).toEqual(f);
  for (const input of [
    '{"q":1}',
    '{"min":101}',
    '{"tracker":"private"}',
    '{"repo":"https://invalid"}',
    '{"quick":8}',
    "bad",
  ])
    expect(decode(input)).toBeNull();
});
it("selects fresh diverse picks and skips stale removals", () => {
  const data = fixture();
  const rows = data.issues.map((i) => ({
    i,
    p: data.repos[i.repo],
    rank: score(i, data.repos[i.repo], {
      ...initial.profile,
      skills: ["React"],
    }),
    change: "",
  }));
  const picks = daily(rows, data.at);
  expect(daily(rows, data.at, ["Python"]).some((r) => r.i.id === 100)).toBe(
    false,
  );
  expect(picks.map((r) => r.i.id)).toEqual([101, 100]);
  expect(unassigned(rows[1])).toBe(true);
  rows[1].i.assignees = ["test"];
  expect(unassigned(rows[1])).toBe(false);
  rows[1].i.assignees = [];
  rows[1].i.stale = true;
  expect(unassigned(rows[1])).toBe(false);
  rows[1].i.complete = false;
  expect(daily(rows, data.at).some((r) => r.i.id === 101)).toBe(false);
});
it("preserves verified zero stars and rejects invalid counts", () => {
  const d = fixture();
  expect(
    schema.parse({ ...d, coverage: { ...d.coverage, stars: 0 } }).coverage
      .stars,
  ).toBe(0);
  expect(
    schema.safeParse({ ...d, coverage: { ...d.coverage, stars: -1 } }).success,
  ).toBe(false);
});
