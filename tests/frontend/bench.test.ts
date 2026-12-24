import { diversify } from "../../src/diversity";
import { it, expect } from "vitest";
import { fixture } from "../fixtures/demo";
import { schema, initial } from "../../src/data";
import { matching } from "../../src/discovery";
import { recommend, rankIssue, types } from "../../src/score";
import { blank } from "../../src/Filters";
for (const model of [recommend, rankIssue])
  for (const n of [5000, 10000, 25000])
    it(
      "bench " + model.name + " " + n,
      () => {
        const source = fixture(n),
          size = JSON.stringify(source).length,
          t = performance.now();
        const d = schema.parse(source),
          parse = performance.now();
        const rows = d.issues
          .map((i) => {
            const p = d.repos[i.repo],
              categories = types(i);
            return {
              i,
              p,
              categories,
              text: i.title.toLowerCase(),
              rank: model(i, p, initial.profile, categories),
              change: "",
            };
          })
          .sort((a, b) => b.rank.total - a.rank.total);
        diversify(rows);
        const rank = performance.now();
        const found = matching(rows, { ...blank, q: "import" }, initial);
        const search = performance.now();
        const filters = matching(
          rows,
          { ...blank, level: ["Beginner"], complete: true },
          initial,
        );
        console.log(
          "BENCH",
          model.name,
          n,
          size,
          ...[
            parse - t,
            rank - parse,
            search - rank,
            performance.now() - search,
          ].map(Math.round),
        );
        expect(found.length).toBeGreaterThan(0);
        expect(filters.length).toBeGreaterThan(0);
      },
      30000,
    );
