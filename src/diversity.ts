import { flags } from "./features";
type Item = {
  i: { repo: number; program: string[]; excluded: boolean };
  rank: { total: number };
};
export function priority(r: Item, prefer = false) {
  return (
    r.rank.total +
    (flags.enableEligibility && prefer && r.i.program.length && !r.i.excluded
      ? 3
      : 0)
  );
}
// Sorted positions remain stable. Skip a consumed position exactly once in the main pass.
export function diversify<T extends Item>(rows: T[], prefer = false) {
  if (!flags.enableDiverseRanking || rows.length < 3) return rows;
  const seen = new Set<number>(),
    used = new Uint32Array(rows.length),
    out: T[] = [];
  const next = new Uint32Array(rows.length);
  for (let n = rows.length - 1; n >= 0; n--)
    next[n] = rows[n].i.repo === rows[n + 1]?.i.repo ? next[n + 1] : n + 1;
  for (let h = 0; h < rows.length; ) {
    if (used[h]) {
      h++;
      continue;
    }
    const id = rows[h].i.repo,
      repeat = out.at(-1)?.i.repo === id && out.at(-2)?.i.repo === id;
    const expand = out.length < 10 && seen.size < 5 && seen.has(id);
    let choice = h;
    if (expand || repeat) {
      for (
        let j = next[h];
        j < rows.length &&
        priority(rows[h], prefer) - priority(rows[j], prefer) <= 5;

      ) {
        if (used[j]) {
          // Compress runs of already selected alternatives across successive picks.
          const start = j;
          while (used[j]) j = used[j];
          used[start] = j;
          continue;
        }
        const repo = rows[j].i.repo;
        if (!seen.has(repo) || (!expand && repo !== id)) {
          choice = j;
          break;
        }
        if (repeat && choice === h && repo !== id) choice = j;
        j = next[j];
      }
    }
    used[choice] = choice + 1;
    out.push(rows[choice]);
    seen.add(rows[choice].i.repo);
  }
  return out;
}
