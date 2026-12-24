import { it, expect } from "vitest";
import { recommend, score, capsV2 } from "../../src/score";
import { flags } from "../../src/features";
import { initial } from "../../src/data";
import { fixture } from "../fixtures/demo";
import { competition } from "../../src/competition";
const d = fixture(),
  i = d.issues[0],
  p = d.repos[0],
  u = { ...initial.profile, skills: i.skills, preferred: i.skills };
it("bounds and explains each contribution", () => {
  const r = recommend(
    {
      ...i,
      description:
        "Expected behavior. Steps. Acceptance criteria. Add test.py.",
    },
    {
      ...p,
      response: {
        sampled: 10,
        minimum: 10,
        responded: 10,
        rate: 1,
        start: "",
        end: "",
        eligible: 10,
      },
    },
    u,
  );
  expect(r.parts).toEqual(capsV2);
  expect(r.total).toBe(100);
  expect(recommend(i, p, u).parts[4]).toBe(5);
  expect(recommend({ ...i, complete: false }, p, u).parts.slice(2, 4)).toEqual([
    0, 0,
  ]);
  for (const status of [
    "BLOCKED",
    "ASSIGNED",
    "LINKED_OPEN_PR",
    "POSSIBLY_IN_PROGRESS",
  ] as const)
    expect(recommend({ ...i, status }, p, u).total).toBe(0);
  expect(
    recommend(i, p, { ...initial.profile, learning: ["Python"] }).parts[0],
  ).toBeLessThan(recommend(i, p, u).parts[0]);
  expect(competition(i).grade).toBe("Low");
  expect(competition({ ...i, competition: 3 }).grade).toBe("High");
  expect(competition({ ...i, complete: false }).grade).toBe("Unknown");
});
it("restores V1 scoring independently", () => {
  flags.enableRecommendationV2 = false;
  try {
    expect(recommend(i, p, u)).toEqual(score(i, p, u));
  } finally {
    flags.enableRecommendationV2 = true;
  }
});
