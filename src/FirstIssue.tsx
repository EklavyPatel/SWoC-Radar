import { captureTracking, normalize } from "./analytics";
import { programBadge } from "./program";
import { useState, useRef, useEffect } from "react";
import { experience, interests, tech, type Local, type Profile } from "./data";
import { Select, Sheet, toggle, SkillOptions } from "./controls";
import ProfileReview from "./ProfileReview";
import { flags } from "./features";
import { IssueCard, type Row } from "./issue";
import { shortlist, timeOptions } from "./guided";
export { shortlist } from "./guided";
type Props = {
  rows: Row[];
  strict?: boolean;
  local: Local;
  update: (v: Partial<Local>) => void;
  close: () => void;
};
export default function FirstIssue({
  rows,
  local,
  update,
  close,
  strict = false,
}: Props) {
  const [p, set] = useState<Profile>(local.draft?.profile ?? local.profile);
  const [step, go] = useState(local.draft?.step ?? 0),
    [time, choose] = useState(local.draft?.time ?? "Flexible");
  const [query, search] = useState("");
  const [extra, allow] = useState<string[]>([]);
  const [only, setOnly] = useState(strict);
  const picks = step === 4 ? shortlist(rows, p, time, extra, only) : [];
  const submission = useRef<ReturnType<typeof captureTracking>>(undefined);
  useEffect(() => {
    if (step !== 4 || !submission.current) return;
    const track = submission.current;
    submission.current = undefined;
    track("recommendations_generated", {
      result_count: picks.length,
      has_results: picks.length ? "yes" : "no",
      experience_level: normalize(p.experience),
      skill_count: p.skills.length,
      swoc_only: only ? "yes" : "no",
    });
  }, [step, picks.length, p.experience, p.skills.length, only]);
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
              Short windows favor focused changes. Explicit issue estimates
              above your limit are excluded. Actual effort depends on project
              familiarity.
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
              Read the issue and guide before requesting assignment.
              Participation rules vary by project. Confirm eligibility with the
              maintainer before contributing.
            </p>
            {!picks.some((r) => !r.relatedReason) && (
              <p>No strong matches were found for your current preferences.</p>
            )}
            {["Strong matches", "Related opportunities"].map((section, k) => {
              const group = picks.filter(
                (r) => Boolean(r.relatedReason) === Boolean(k),
              );
              return group.length ? (
                <section key={section}>
                  <h3>{section}</h3>
                  {group.map((r) => (
                    <div key={r.i.id}>
                      {r.relatedReason && <p>{r.relatedReason}</p>}
                      <details className="pickReason">
                        <summary>
                          {r.rank.specific.length
                            ? "Matches " + r.rank.specific.join(", ")
                            : "Related task"}{" "}
                          · {programBadge(r.i)} · Why this pick
                        </summary>
                        <p>{r.explanation}</p>
                      </details>
                      <IssueCard
                        origin="recommendations"
                        {...r}
                        local={{ ...local, profile: p }}
                        update={update}
                      />
                    </div>
                  ))}
                </section>
              ) : null;
            })}
            <details open={!picks.length}>
              <summary>Adjust shortlist</summary>
              <label className="row">
                <input
                  type="checkbox"
                  checked={!only}
                  onChange={() => setOnly(!only)}
                />
                Include eligibility unconfirmed
              </label>
              {[
                "Related technologies",
                "Documentation tasks",
                "Higher complexity",
                "Other interests",
              ].map((x) => (
                <label key={x} className="row">
                  <input
                    type="checkbox"
                    checked={extra.includes(x)}
                    onChange={() => allow(toggle(extra, x))}
                  />
                  Include {x.toLowerCase()}
                </label>
              ))}
              <div className="row wrap">
                <button className="choice" onClick={() => go(0)}>
                  Edit skills
                </button>
                <button className="choice" onClick={() => go(3)}>
                  Adjust time
                </button>
              </div>
            </details>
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
                if (step === 3) submission.current = captureTracking();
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
              allow([]);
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
