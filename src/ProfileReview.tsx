import { captureTracking } from "./analytics";
import { useState, useEffect, useRef } from "react";
import { z } from "zod";
import { aliases, days, tech, type Profile } from "./data";
import { github, username, problem, type PublicClient } from "./github";
import { Select, toggle } from "./controls";
const name = z.string();
const account = z.object({
  login: name,
  type: name,
  public_repos: z.number().nonnegative().optional(),
});
const project = z.object({
  private: z.literal(false),
  archived: z.boolean(),
  fork: z.boolean(),
  is_template: z.boolean().optional(),
  name,
  language: name.nullish(),
  topics: z.array(name).optional(),
  description: name.nullish(),
  pushed_at: z.iso.datetime().nullish(),
  owner: z.object({ login: name }),
});
type Repo = z.infer<typeof project>;
export function infer(repos: Repo[]) {
  const totals = new Map<string, number>();
  const candidates: Repo[] = [];
  for (const r of repos) {
    if (
      r.archived ||
      r.is_template ||
      /\b(?:generated|template|boilerplate)\b/i.test(
        r.name + " " + (r.description || ""),
      )
    )
      continue;
    candidates.push(r);
    const weight =
      (r.fork ? 0.15 : 1) * (r.pushed_at && days(r.pushed_at) < 180 ? 1 : 0.55);
    const found = new Set<string>();
    const add = (token: string, amount: number) => {
      const key = aliases.get(token.toLowerCase());
      if (!key || found.has(key)) return;
      found.add(key);
      totals.set(key, (totals.get(key) || 0) + weight * amount);
    };
    add(r.language || "", 4);
    for (const token of r.topics || []) add(token.replaceAll("-", " "), 2);
    for (const token of (r.description || "").match(
      /[a-z][a-z0-9+#]*(?:\.[a-z]+)*/gi,
    ) || [])
      if (
        token.length > 2 &&
        !["node", "express", "react", "swift", "rust"].includes(
          token.toLowerCase(),
        )
      )
        add(token, 1);
  }
  return { totals, candidates };
}
export async function analyze(
  handle: string,
  signal: AbortSignal,
  sample = false,
  client: PublicClient = github,
) {
  const path = "/users/" + username(handle);
  const user = account.parse((await client.get(path, signal)).body);
  if (user.type !== "User")
    throw Error(
      "Choose a personal GitHub account. Organizations cannot indicate personal preferences.",
    );
  const login = username(user.login);
  const reply = await client.get(
    "/users/" + login + "/repos?type=owner&sort=pushed&per_page=100",
    signal,
  );
  const repos = z.array(project).max(100).parse(reply.body);
  if (repos.some((r) => r.owner.login.toLowerCase() !== login.toLowerCase()))
    throw Error("Profile ownership changed. Try again.");
  const { totals, candidates } = infer(repos);
  let sampled = 0,
    partial = false;
  const originals = candidates
    .filter(
      (r) => !r.fork && /^[\w.-]+$/.test(r.name) && !/^\.{1,2}$/.test(r.name),
    )
    .sort(
      (a, b) =>
        Number(!!b.language) - Number(!!a.language) ||
        (b.pushed_at ?? "").localeCompare(a.pushed_at ?? ""),
    );
  const seen = new Set<string>();
  const diverse = originals.filter((r) => {
    if (!r.language || seen.has(r.language)) return false;
    seen.add(r.language);
    return true;
  });
  const chosen = [
    ...diverse,
    ...originals.filter((r) => !diverse.includes(r)),
  ].slice(0, 5);
  let sampling = !sample
    ? "Detailed analysis disabled."
    : !chosen.length
      ? "No eligible original projects."
      : "";
  if (sample)
    for (const r of chosen) {
      try {
        const langs = z
          .record(name, z.number().nonnegative())
          .parse(
            (
              await client.get(
                "/repos/" + login + "/" + r.name + "/languages",
                signal,
              )
            ).body,
          );
        const total = Object.values(langs).reduce((a, b) => a + b, 0);
        if (!total) {
          sampling = "Some repositories have no language data.";
          continue;
        }
        for (const [lang, n] of Object.entries(langs)) {
          const skill = aliases.get(lang.toLowerCase());
          if (skill && total && n >= total * 0.1)
            totals.set(skill, (totals.get(skill) || 0) + n / total);
        }
        sampled++;
      } catch (error) {
        signal.throwIfAborted();
        sampling =
          error instanceof Error && /limit/.test(error.message)
            ? "GitHub request budget or access limit reached."
            : "GitHub language data unavailable.";
        partial = true;
        break;
      }
    }
  return {
    detected: [...totals.keys()].sort(
      (a, b) => totals.get(b)! - totals.get(a)!,
    ),
    examined: repos.length,
    originals: repos.filter((r) => !r.fork).length,
    skipped: repos.length - candidates.length,
    more: reply.next || (user.public_repos ?? 0) > repos.length,
    sampled,
    sampling,
    eligible: originals.length,
    partial,
    at: new Date(reply.at).toLocaleString(),
  };
}
export function mergeSkills(
  p: Profile,
  selected: string[],
  replace: boolean,
): Profile {
  selected = selected.filter((s) => !p.avoid?.includes(s));
  const additions = selected.filter(
    (x) => !p.skills.includes(x) || p.imported?.includes(x),
  );
  return {
    ...p,
    skills: [...new Set([...(replace ? [] : p.skills), ...selected])],
    imported: [
      ...new Set([...(replace ? [] : p.imported || []), ...additions]),
    ],
  };
}
type Props = { profile: Profile; save: (p: Profile) => void };
export default function ProfileReview({ profile, save }: Props) {
  const [value, type] = useState(""),
    [report, set] = useState<Awaited<ReturnType<typeof analyze>>>(),
    [skills, select] = useState<string[]>([]),
    [sample, extra] = useState(false),
    [error, fail] = useState(""),
    [loading, busy] = useState(false),
    [replace, change] = useState(false),
    [msg, note] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  return (
    <div className="importer">
      <p>
        Read public repository languages, topics and descriptions from GitHub.
        Only skills you approve are saved on this device. No login or token
        needed.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (loading) return;
          const c = new AbortController();
          controller.current = c;
          set(undefined);
          fail("");
          busy(true);
          note("");
          select([]);
          try {
            const track = captureTracking();
            const result = await analyze(value, c.signal, sample);
            if (!c.signal.aborted) {
              set(result);
              track("github_personalized", {
                repositories_examined: result.examined,
                detected_skill_count: result.detected.length,
                detailed_sampling: sample ? "yes" : "no",
              });
            }
          } catch (e) {
            if (!c.signal.aborted) fail(problem(e));
          } finally {
            busy(false);
          }
        }}
      >
        <input
          aria-label="GitHub username"
          placeholder="@username or GitHub profile URL"
          value={value}
          maxLength={100}
          disabled={loading}
          onChange={(e) => {
            type(e.target.value);
            set(undefined);
          }}
        />
        <label>
          <input
            type="checkbox"
            disabled={loading}
            checked={sample}
            onChange={() => {
              extra(!sample);
              set(undefined);
              select([]);
            }}
          />
          Sample language breakdowns for up to five original projects
        </label>
        <button className="primary" disabled={loading}>
          {loading ? "Reading public projects…" : "Analyze profile"}
        </button>{" "}
        {loading && (
          <button type="button" onClick={() => controller.current?.abort()}>
            Cancel
          </button>
        )}
      </form>
      <div role="status">{error || msg}</div>
      {report && (
        <>
          <p>
            {report.examined} examined · {report.originals} originals ·{" "}
            {report.skipped} skipped · {report.sampled} sampled · {report.at}
          </p>
          {report.more && (
            <p>Showing the first 100 recently pushed repositories.</p>
          )}
          <p>
            {report.sampled} of {report.eligible} eligible originals sampled.{" "}
            {report.sampling} Suggestions use primary languages, topics,
            descriptions and any sampled languages representing at least 10% of
            a project.
          </p>
          <h3>
            {report.detected.length
              ? "Detected technologies"
              : "No reliable technologies detected"}
          </h3>
          <p>
            Project metadata does not prove expertise. Choose the skills you are
            comfortable using.
          </p>
          <div className="row wrap">
            {report.detected.map((t) => (
              <button
                key={t}
                className="choice"
                disabled={profile.avoid?.includes(t)}
                aria-pressed={skills.includes(t)}
                onClick={() => select(toggle(skills, t))}
              >
                {t}
                {profile.avoid?.includes(t) ? " (excluded)" : ""}
              </button>
            ))}
          </div>
          <h3>Add missing skills</h3>
          <Select
            name="Add missing skill"
            options={[
              "Choose technology",
              ...tech.filter(
                (s) => !skills.includes(s) && !profile.avoid?.includes(s),
              ),
            ]}
            value="Choose technology"
            set={(s) => {
              if (tech.includes(s)) select([...skills, s]);
            }}
          />
          <div className="row wrap">
            {skills
              .filter((s) => !report.detected.includes(s))
              .map((s) => (
                <button
                  className="choice"
                  key={s}
                  onClick={() => select(toggle(skills, s))}
                >
                  {s} ×
                </button>
              ))}
          </div>
          {profile.skills.length > 0 && (
            <label>
              <input
                type="checkbox"
                checked={replace}
                onChange={() => change(!replace)}
              />
              Replace my existing skills instead of merging
            </label>
          )}
          <button
            className="primary"
            disabled={!skills.length}
            onClick={() => save(mergeSkills(profile, skills, replace))}
          >
            Confirm skills
          </button>
        </>
      )}
      {!!profile.imported?.length && (
        <button
          className="choice"
          onClick={() => {
            github.clearProfile();
            set(undefined);
            type("");
            save({
              ...profile,
              skills: profile.skills.filter(
                (t) => !profile.imported?.includes(t),
              ),
              imported: [],
            });
          }}
        >
          Disconnect and clear imported skills
        </button>
      )}
    </div>
  );
}
