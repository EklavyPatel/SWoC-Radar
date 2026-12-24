import { it, expect } from "vitest";
import { diversify } from "../../src/diversity";
for (const count of [0, 1, 2, 5, 200])
  it("stable feed with " + count + " projects", () => {
    const rows = Array.from({ length: count ? 25000 : 0 }, (_, id) => ({
      id,
      i: {
        repo: Math.floor((id * count) / 25000),
        program: [],
        excluded: false,
      },
      rank: { total: 70 },
    }));
    const result = diversify(rows);
    expect(new Set(result).size).toBe(rows.length);
    expect(new Set(result.slice(0, 10).map((r) => r.i.repo)).size).toBe(
      Math.min(5, count),
    );
    expect(result.slice(0, 40)).toEqual(diversify(rows).slice(0, 40));
    if (count === 1) expect(result.every((r, k) => r.id === k)).toBe(true);
    if (count > 1)
      expect(
        result
          .slice(0, 18)
          .some(
            (r, k) =>
              result[k + 1].i.repo === r.i.repo &&
              result[k + 2].i.repo === r.i.repo,
          ),
      ).toBe(false);
  });
it("does not demote substantially stronger candidates", () => {
  const rows = [1, 1, 1, 2].map((repo) => ({
    i: { repo, program: [], excluded: false },
    rank: { total: repo === 1 ? 99 : 30 },
  }));
  expect(diversify(rows)).toEqual(rows);
});
