import type { Issue } from "./data";
import labels from "../config/label_mappings.json";
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const recognized = new Set(labels.program.map(normalize));
const other =
  /^(?:event |program )?(?:nsoc|gssoc|girlscript summer of code|gsoc|google summer of code|hacktoberfest|jwoc|wocs|ssoc|ecsoc)(?: ?(?:20)?\d{2})?(?:$| )/;
const swoc =
  /^(?:swoc|social winter of code)(?: ?(?:season ?7|s ?7|7|26|27))?(?=$| )/;
const cache = new WeakMap<Issue, ReturnType<typeof classify>>();
function classify(i: Issue) {
  const names = i.labels.map(normalize);
  const repo = i.url.split("/").slice(3, 5).join("/");
  const custom =
    (labels.projectPrograms as Record<string, string[]>)[repo] ?? [];
  const labelled = [...names, ...i.program.map(normalize)].some(
    (n) => recognized.has(n) || custom.some((x) => normalize(x) === n),
  );
  let supported = labelled || !!i.instruction;
  let foreign = names.some((n) => other.test(n));
  const excluded = i.excluded || names.some((n) => labels.excluded.includes(n));
  // Only designations, not ordinary mentions in prose, history or code.
  const clean = (s: string) =>
    s
      .replace(/<!--[^]*?(?:-->|$)|\[[^\]]*\]\([^)]+\)/g, " ")
      .replace(
        /(?:```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`|https?:\/\/\S+)/g,
        " ",
      );
  function designation(line: string, title = false) {
    if (/^\s*>|^ {4}/.test(line)) return;
    const n = normalize(line);
    const instruction =
      /^(?:(?:this )?(?:issue|task) (?:is )?(?:only |reserved )?(?:for|part of|under)|program|event|participation|eligible for) /;
    const task = n.replace(instruction, "");
    const match = task.match(other) ?? task.match(swoc);
    if (!match) return;
    const tail = task.slice(match[0].length).trim();
    if (
      /^(?:season |s ?)?\d|^(?:history|previous|archive|guide|experience|documentation|recap|last year)\b/.test(
        tail,
      )
    )
      return;
    if (
      n !== task ||
      !tail ||
      /^(task|issue|project|contribution|challenge|approved)\b/.test(tail) ||
      (title && /[:\]\-–—|]/.test(line))
    ) {
      if (other.test(task)) foreign = true;
      else supported = true;
    }
  }
  const title = clean(i.title);
  designation(title, true);
  for (const category of title.matchAll(/\[([^\]]+)\]/g))
    designation(category[1]);
  for (const line of clean(i.description).split(/\r?\n/)) designation(line);
  const kind = excluded
    ? "EXPLICITLY_EXCLUDED"
    : foreign
      ? supported
        ? "MULTIPLE_PROGRAMS"
        : "OTHER_PROGRAM"
      : supported
        ? "SWOC_CONFIRMED_LABEL"
        : "SWOC_UNCONFIRMED";
  return {
    kind,
    labelled,
    eligible: !excluded && (!foreign || supported),
    supported,
  };
}
export function program(i: Issue) {
  let result = cache.get(i);
  if (!result) {
    result = classify(i);
    cache.set(i, result);
  }
  return result;
}
export function programBadge(i: Issue) {
  const r = program(i);
  if (r.kind === "EXPLICITLY_EXCLUDED")
    return r.supported ? "Conflicting SWoC evidence" : "SWoC excluded";
  if (r.kind === "OTHER_PROGRAM") return "Other program";
  if (r.kind === "MULTIPLE_PROGRAMS") return "SWoC + other program";
  return r.labelled
    ? "SWoC labelled"
    : i.instruction
      ? "Project instructions"
      : r.supported
        ? "SWoC mentioned"
        : "Eligibility unconfirmed";
}
