import { flags } from "./features";
import { Cpu, WandSparkles, SlidersHorizontal, X } from "lucide-react";
import {
  days,
  levels,
  statuses,
  label,
  tech,
  interests,
  type Profile,
} from "./data";
import { icons } from "./issue";
import { Select, toggle } from "./controls";
export const sorts = [
  "Best match",
  "Newest first",
  "Recently updated",
  "Lowest competition",
  "Recently verified",
];
export const dates = ["Any time", "Today", "Past week", "Past month"];
export const blank = {
  q: "",
  quick: 0,
  sort: sorts[0],
  level: [] as string[],
  status: [] as string[],
  skill: "All technologies",
  repo: "All repositories",
  kind: "All types",
  created: dates[0],
  updated: dates[0],
  mine: false,
  swoc: false,
  otherPrograms: false,
  clear: false,
  removed: false,
  complete: false,
  min: 0,
  crowd: "Any competition",
  confidence: "Any confidence",
  verified: "Any check",
  response: "All samples",
};
const advanced: [
  "crowd" | "confidence" | "verified" | "response",
  string,
  string[],
][] = [];
if (flags.enableCompetitionIntelligence)
  advanced.push([
    "crowd",
    "Competition",
    [blank.crowd, "Low", "Moderate", "High", "Unknown"],
  ]);
advanced.push(
  [
    "confidence",
    "Evidence confidence",
    [blank.confidence, "High", "Moderate", "Low"],
  ],
  [
    "verified",
    "Last deep check",
    [blank.verified, "Past hour", "Past six hours", "Past day"],
  ],
);
if (flags.enableMaintainerInsights)
  advanced.push([
    "response",
    "Project responses",
    [
      blank.response,
      "Sufficient sample",
      "Observed replies",
      "Insufficient data",
    ],
  ]);
export function inRange(t: string, d: string) {
  return !dates.indexOf(d) || days(t) < [0, 1, 7, 30][dates.indexOf(d)];
}

type FilterProps = {
  f: typeof blank;
  filter: (value: Partial<typeof blank>) => void;
};
export function Filters({
  f,
  filter,
  profile,
  show,
  setSuggestion,
  repos,
  counts,
  simple,
  mode,
  prioritize,
}: FilterProps & {
  profile: Profile;
  show: (s: string) => void;
  setSuggestion: (s: string) => void;
  repos: string[];
  counts: Map<string, number>;
  simple: boolean;
  mode: (v: boolean) => void;
  prioritize: () => void;
}) {
  return (
    <>
      <div className="row spread">
        <h2>
          <SlidersHorizontal /> Filters
        </h2>
        <button className="mint" onClick={() => filter(blank)}>
          Clear filters
        </button>
      </div>
      <section className="stack">
        <h3>
          <Cpu /> My skills <button onClick={() => show("prefs")}>Edit</button>
        </h3>
        {profile.skills.length ? (
          <>
            <div className="row wrap tags">
              {profile.skills.map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            <label>
              <input
                type="checkbox"
                checked={f.mine}
                onChange={() => filter({ mine: !f.mine })}
              />
              Only matching skills
            </label>
          </>
        ) : (
          <div className="startStack">
            <p>Rank issues for your stack and experience.</p>
            <div className="suggestions">
              {["Python", "TypeScript", "React", "Java"].map((skill) => (
                <button
                  key={skill}
                  aria-label={"Start with " + skill}
                  onClick={() => {
                    setSuggestion(skill);
                    show("prefs");
                  }}
                >
                  {skill}
                </button>
              ))}
            </div>
            <button className="primary" onClick={() => show("prefs")}>
              <WandSparkles />
              Personalize feed
            </button>
          </div>
        )}
      </section>
      {flags.enableAdvancedFilters && (
        <div className="modes" role="group" aria-label="Filter mode">
          {["Simple", "Advanced"].map((n, k) => (
            <button
              key={n}
              aria-pressed={simple === (k === 0)}
              onClick={() => mode(k === 0)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      <label className="programPref">
        <input
          type="checkbox"
          checked={f.swoc}
          onChange={() => filter({ swoc: !f.swoc, otherPrograms: false })}
        />
        SWoC-labelled only
      </label>
      {!f.swoc && (
        <label className="programPref">
          <input
            type="checkbox"
            checked={f.otherPrograms}
            onChange={() => filter({ otherPrograms: !f.otherPrograms })}
          />
          Include other programs
        </label>
      )}
      {f.swoc && (
        <button className="choice" onClick={() => filter({ swoc: false })}>
          Include eligibility unconfirmed
        </button>
      )}
      {flags.enableEligibility && (
        <label className="programPref">
          <input
            type="checkbox"
            checked={!!profile.prioritize}
            onChange={prioritize}
          />
          Prioritize SWoC-labelled issues
        </label>
      )}
      {simple ? (
        <section>
          <h3>Quick choices</h3>
          {[
            [
              "Beginner-friendly",
              f.level.includes("Beginner"),
              () => filter({ level: toggle(f.level, "Beginner") }),
            ],
            [
              "Likely available",
              f.status.includes("LIKELY_AVAILABLE"),
              () =>
                filter({
                  status: f.status.includes("LIKELY_AVAILABLE")
                    ? []
                    : ["LIKELY_AVAILABLE"],
                  quick: 0,
                }),
            ],

            [
              "Recently created",
              f.created === "Past week",
              () =>
                filter({
                  created:
                    f.created === "Past week" ? blank.created : "Past week",
                }),
            ],
            ...(flags.enableCompetitionIntelligence
              ? [
                  [
                    "Low competition",
                    f.crowd === "Low",
                    () =>
                      filter({
                        crowd: f.crowd === "Low" ? blank.crowd : "Low",
                      }),
                  ],
                ]
              : []),
          ].map(([name, checked, call]) => (
            <label key={String(name)}>
              <input
                type="checkbox"
                checked={!!checked}
                onChange={call as () => void}
              />
              {String(name)}
            </label>
          ))}
          <Select
            name="Technology"
            options={[blank.skill, ...tech]}
            value={f.skill}
            set={(skill) => filter({ skill })}
          />
          {f.min ||
          f.complete ||
          f.removed ||
          f.clear ||
          f.repo !== blank.repo ||
          f.kind !== blank.kind ||
          f.updated !== blank.updated ||
          f.response !== blank.response ||
          f.confidence !== blank.confidence ||
          f.verified !== blank.verified ||
          f.level.some((n) => n !== "Beginner") ||
          f.status.some((n) => n !== "LIKELY_AVAILABLE") ||
          ![blank.crowd, "Low"].includes(f.crowd) ||
          ![blank.created, "Past week"].includes(f.created) ? (
            <button className="choice" onClick={() => mode(false)}>
              Advanced filters active
            </button>
          ) : null}
        </section>
      ) : (
        <>
          <section>
            <h3>Difficulty</h3>
            {levels.map((x) => (
              <label key={x}>
                <input
                  type="checkbox"
                  aria-label={x}
                  checked={f.level.includes(x)}
                  onChange={() => filter({ level: toggle(f.level, x) })}
                />
                {x}
                <code>{counts.get(x) || 0}</code>
              </label>
            ))}
          </section>
          <section>
            <h3>Availability</h3>
            {statuses.map((x, k) => {
              const Icon = icons[k];
              return (
                <label key={x}>
                  <input
                    type="checkbox"
                    checked={f.status.includes(x)}
                    onChange={() =>
                      filter({
                        status: toggle(f.status, x),
                        quick: f.quick === 2 ? 0 : f.quick,
                      })
                    }
                  />
                  <Icon className={"s" + k} />
                  {label(x)}
                  <code>{counts.get(x) || 0}</code>
                </label>
              );
            })}
            <button
              className="mint"
              onClick={() =>
                filter({
                  status: f.status.length ? [] : [...statuses],
                  quick: f.quick === 2 ? 0 : f.quick,
                })
              }
            >
              {f.status.length ? "Use defaults" : "Include all statuses"}
            </button>
          </section>
          <section>
            {(
              [
                ["skill", "Technology", [blank.skill, ...tech]],
                ["repo", "Repository", [blank.repo, ...repos]],
                ["kind", "Issue type", [blank.kind, ...interests]],
                ["created", "Created", dates],
                ["updated", "Updated", dates],
                ...(flags.enableAdvancedFilters ? advanced : []),
              ] as const
            ).map(([k, n, opts]) => (
              <div key={k}>
                <h3>{n}</h3>
                <Select
                  name={n}
                  options={[...opts]}
                  value={f[k]}
                  set={(s) => filter({ [k]: s })}
                />
              </div>
            ))}
          </section>
          <section>
            {(
              [
                ["clear", "No detected interest"],
                ["removed", "Newly unassigned"],
                ["complete", "Complete evidence only"],
              ] as const
            ).map(([k, n]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={f[k]}
                  onChange={() => filter({ [k]: !f[k] })}
                />
                {n}
              </label>
            ))}
            <h3>Minimum match · {f.min}</h3>
            <input
              aria-label="Minimum match"
              type="range"
              value={f.min}
              onChange={(e) => filter({ min: +e.target.value })}
            />
          </section>
        </>
      )}
    </>
  );
}

export function ActiveFilters({ f, filter }: FilterProps) {
  const active: { text: string; reset: Partial<typeof blank> }[] = [];
  if (flags.enableAdvancedFilters)
    for (const [k, n] of advanced)
      if (f[k] !== blank[k])
        active.push({ text: n + " · " + f[k], reset: { [k]: blank[k] } });
  for (const key of ["repo", "kind", "skill", "created", "updated"] as const) {
    if (f[key] !== blank[key])
      active.push({
        text:
          (key === "created" || key === "updated" ? key + " · " : "") + f[key],
        reset: { [key]: blank[key] },
      });
  }
  for (const [key, name] of [
    ["swoc", "SWoC only"],
    ["otherPrograms", "Other programs"],
    ["complete", "Complete checks"],
    ["mine", "My skills"],
    ["removed", "Newly unassigned"],
    ["clear", "No interest"],
  ] as const) {
    if (f[key]) active.push({ text: name, reset: { [key]: false } });
  }
  if (f.min) active.push({ text: "Score ≥ " + f.min, reset: { min: 0 } });
  for (const level of f.level)
    active.push({ text: level, reset: { level: toggle(f.level, level) } });
  if (f.quick !== 2 && f.status.length === statuses.length)
    active.push({ text: "All statuses", reset: { status: [] } });
  else if (f.quick !== 2)
    for (const status of f.status)
      active.push({
        text: label(status),
        reset: { status: toggle(f.status, status) },
      });
  if (!active.length) return null;
  return (
    <div className="row wrap applied">
      {active.map(({ text, reset }, k) => (
        <button
          key={k}
          onClick={() => filter(reset)}
          aria-label={"Remove filter " + text}
        >
          {text}
          <X />
        </button>
      ))}
    </div>
  );
}
