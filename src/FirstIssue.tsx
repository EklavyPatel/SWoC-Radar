import { useState } from "react";
import { experience, interests, tech, type Local, type Profile } from "./data";
import { Select, Sheet, toggle, SkillOptions } from "./controls";
import ProfileReview from "./ProfileReview";
import { flags } from "./features";
import { IssueCard, type Row } from "./issue";
import { competition } from "./competition";
import { recommend } from "./score";
const timeOptions = [
  "Less than one hour",
  "One to three hours",
  "Half a day",
  "Multiple days",
  "Flexible",
];
export function shortlist(rows: Row[], profile: Profile, time: string) {
  const items = rows
    .filter(
      ({ i }) =>
        !i.liveClosed &&
        !i.locked &&
        !i.excluded &&
        !i.assignees.length &&
        i.status === "LIKELY_AVAILABLE" &&
        i.difficulty === "Beginner" &&
        i.complete &&
        competition(i).grade === "Low" &&
        (!flags.enableProfilePersonalization ||
          !i.skills.some((t) => profile.avoid?.includes(t))),
    )
    .map((r) => {
      const rank = recommend(r.i, r.p, profile);
      const explicit = r.i.description.match(
        /(?:estimated (?:time|effort)|time estimate)\s*[:=-]\s*(\d+)\s*(minutes?|hours?|days?)/i,
      );
      const hours = explicit
        ? Number(explicit[1]) *
          (/^m/i.test(explicit[2]) ? 1 / 60 : /^d/i.test(explicit[2]) ? 24 : 1)
        : null;
      const fits =
        hours !== null &&
        hours <= [1, 3, 5, Infinity, -1][timeOptions.indexOf(time)];
      const order =
        rank.total +
        Number(!!r.p.guide) * 2 +
        Number(!!r.i.program.length) * 3 +
        Number(fits) * 2;
      return { ...r, rank, order, fits };
    })
    .filter(
      (r) =>
        r.rank.specific.length ||
        r.rank.general.length ||
        (flags.enableProfilePersonalization &&
          r.i.skills.some((s) => profile.learning?.includes(s))) ||
        (!profile.skills.length &&
          !profile.interests.length &&
          (!flags.enableProfilePersonalization || !profile.learning?.length)),
    )
    .sort(
      (a, b) =>
        b.order - a.order ||
        (b.i.verified || "").localeCompare(a.i.verified || "") ||
        a.i.id - b.i.id,
    );
  const seen = new Set<number>();
  const preferred = items.filter(({ p }) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const selected = new Set(preferred);
  return [...preferred, ...items.filter((r) => !selected.has(r))].slice(0, 5);
}
type Props = {
  rows: Row[];
  local: Local;
  update: (v: Partial<Local>) => void;
  close: () => void;
};
export default function FirstIssue({ rows, local, update, close }: Props) {
  const [p, set] = useState<Profile>(local.draft?.profile ?? local.profile);
  const [step, go] = useState(local.draft?.step ?? 0),
    [time, choose] = useState(local.draft?.time ?? "Flexible");
  const [query, search] = useState("");
  const picks = step === 4 ? shortlist(rows, p, time) : [];
  const later = () => {
    update({ draft: { profile: p, step, time }, done: true });
    close();
  };
  function chips(key: "skills" | "interests", items: string[]) {
    return (
      <div className="row wrap">
        {items.map((s) => (
          <button
            key={s}
            className="choice"
            aria-pressed={p[key].includes(s)}
            onClick={() => set({ ...p, [key]: toggle(p[key], s) })}
          >
            {s}
          </button>
        ))}
      </div>
    );
  }
  return (
    <Sheet title="Find my first issue" close={later}>
      <div className="firstFlow">
        <p>Step {step + 1} of 5 · Optional guide</p>
        <h2>
          {
            [
              "Choose your skills",
              "Your experience",
              "What interests you?",
              "Available time",
              "Your shortlist",
            ][step]
          }
        </h2>
        {step === 0 && (
          <>
            {flags.enableProfilePersonalization && (
              <details>
                <summary>Personalize with GitHub</summary>
                <ProfileReview profile={p} save={set} />
              </details>
            )}
            <input
              aria-label="Find technology"
              placeholder="Search technologies"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {chips(
              "skills",
              tech.filter((s) => s.toLowerCase().includes(query.toLowerCase())),
            )}
            <SkillOptions profile={p} save={set} />
          </>
        )}
        {step === 1 && (
          <div className="grid gap-2">
            {[
              "I have never contributed",
              "I have made a few contributions",
              "I am comfortable with open source",
              "I am experienced",
            ].map((s, k) => (
              <button
                className="choice"
                aria-pressed={p.experience === experience[k]}
                key={s}
                onClick={() => set({ ...p, experience: experience[k] })}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {step === 2 && (
          <>
            {chips("interests", interests)}
            <h3>Technical focus</h3>
            {chips("skills", ["Python"])}
          </>
        )}
        {step === 3 && (
          <>
            <p>
              Time is a preference. Only explicit issue estimates influence
              ordering. Actual effort varies.
            </p>
            <Select
              name="Available time"
              options={timeOptions}
              value={time}
              set={choose}
            />
          </>
        )}
        {step === 4 && (
          <>
            <p>
              Read the full issue and contribution guide, then verify
              availability. Only checked beginner issues with low detected
              competition are shown.
            </p>
            {!picks.length && (
              <p>
                No suitable issues right now. Adjust your selections or check
                the next refresh.
              </p>
            )}
            {picks.map((r) => (
              <div key={r.i.id}>
                <p className="pickReason">
                  {r.rank.specific.join(", ") ||
                    r.rank.general.join(", ") ||
                    "Beginner task"}{" "}
                  · {r.i.reason}
                  {r.fits ? " · Fits stated estimate" : ""}
                </p>
                <IssueCard {...r} local={local} update={update} />
              </div>
            ))}
          </>
        )}
        <div className="wizardFoot row spread">
          <button onClick={() => (step ? go(step - 1) : later())}>
            {step ? "Back" : "Continue later"}
          </button>
          <button
            className="primary"
            onClick={() => {
              if (step < 4) {
                go(step + 1);
                document.querySelector("dialog")?.scrollTo?.(0, 0);
              } else {
                update({ profile: p, draft: undefined, done: true });
                close();
              }
            }}
          >
            {step === 4
              ? "Save preferences"
              : step === 3
                ? "Find issues"
                : "Continue"}
          </button>
        </div>
        <div className="row wrap">
          <button
            onClick={() => {
              set(local.profile);
              choose("Flexible");
              go(0);
              search("");
              update({ draft: undefined });
            }}
          >
            Restart
          </button>
          <button
            onClick={() => {
              update({ draft: undefined, done: true });
              close();
            }}
          >
            Skip guide
          </button>
          {step > 0 && <button onClick={later}>Continue later</button>}
        </div>
      </div>
    </Sheet>
  );
}
