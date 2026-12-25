import { analyticsAvailable } from "./analytics";
import { AnalyticsChoice } from "./AnalyticsChoice";
import { flags } from "./features";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { X, Check, ArrowRight, Search, Sparkles } from "lucide-react";
import { experience, interests, levels, tech, type Profile } from "./data";

export function Sheet({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const prior = document.activeElement;
    d.showModal();
    d.querySelector<HTMLInputElement>("[data-initial-focus]")?.focus();
    return () => {
      d.close();
      if (prior instanceof HTMLElement && prior.isConnected)
        prior.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <motion.section
        initial={{ opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.16 }}
      >
        <div className="row spread sticky top-0 z-10 sheetHead">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </motion.section>
    </dialog>
  );
}
export function Select({
  name,
  value,
  options,
  set,
}: {
  name: string;
  value: string;
  options: string[];
  set: (s: string) => void;
}) {
  return (
    <select
      aria-label={name}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {options.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </select>
  );
}
export function toggle(list: string[], s: string) {
  return list.includes(s) ? list.filter((x) => x !== s) : [...list, s];
}
export function Preferences({
  launch,
  resume,
  profile,
  save,
  close,
  reset,
}: {
  profile: Profile;
  save: (p: Profile) => void;
  close: () => void;
  reset: () => void;
  launch: (target: "first" | "profile", selection: Profile) => void;
  resume: boolean;
}) {
  const [p, set] = useState(profile),
    [step, go] = useState(0),
    [query, search] = useState("");
  const shown = tech.filter((s) =>
    s.toLowerCase().includes(query.toLowerCase().trim()),
  );
  const stacks: Record<string, string[]> = {
    "Web apps": ["TypeScript", "React", "CSS"],
    "Python & data": ["Python", "pandas", "NumPy"],
    Backend: ["Node.js", "SQL", "Docker"],
  };
  function chips(field: "skills" | "interests", options: string[]) {
    return (
      <div className="row wrap">
        {options.map((x) => (
          <button
            key={x}
            aria-pressed={p[field].includes(x)}
            className="choice"
            onClick={() => set({ ...p, [field]: toggle(p[field], x) })}
          >
            {p[field].includes(x) && <Check />}
            {x}
          </button>
        ))}
      </div>
    );
  }
  return (
    <Sheet title="Preferences" close={close}>
      {analyticsAvailable && <AnalyticsChoice />}
      <div className="steps" aria-hidden>
        {[0, 1, 2].map((n) => (
          <i key={n} className={step >= n ? "filled" : ""} />
        ))}
      </div>
      <p>Step {step + 1} of 3 · Saved on this device</p>
      <h2>
        {
          [
            "What do you work with?",
            "What’s your experience?",
            "What interests you?",
          ][step]
        }
      </h2>
      {step === 0 ? (
        <>
          {(flags.enableFirstContributionMode ||
            flags.enableProfilePersonalization) && (
            <div className="welcome">
              {flags.enableFirstContributionMode && (
                <button className="primary" onClick={() => launch("first", p)}>
                  {resume ? "Resume first issue guide" : "Find my first issue"}
                </button>
              )}
              {flags.enableProfilePersonalization && (
                <button className="choice" onClick={() => launch("profile", p)}>
                  Personalize with GitHub
                </button>
              )}
            </div>
          )}
          <p>
            Pick individual skills or start with a stack. You can adjust any
            selection.
          </p>
          {flags.enableProfilePersonalization && (
            <SkillOptions profile={p} save={set} />
          )}
          <div className="row wrap presets">
            {Object.keys(stacks).map((key) => (
              <button
                key={key}
                onClick={() =>
                  set({
                    ...p,
                    skills: [...new Set([...p.skills, ...stacks[key]])],
                  })
                }
              >
                <Sparkles />
                {key}
              </button>
            ))}
          </div>
          <div className="search row">
            <Search />
            <input
              aria-label="Search skills"
              placeholder="Filter skills…"
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="row spread my-2">
            <span>{p.skills.length} selected</span>
            <button onClick={() => set({ ...p, skills: [] })}>
              Clear selection
            </button>
          </div>
          {shown.length ? (
            chips("skills", shown)
          ) : (
            <p>No skills match that term.</p>
          )}
        </>
      ) : step === 1 ? (
        <>
          <p>
            We use this to prioritize difficulty levels. You can still browse
            every issue.
          </p>
          <div className="grid gap-2">
            {experience.map((s) => (
              <button
                key={s}
                className="choice"
                aria-pressed={p.experience === s}
                onClick={() => set({ ...p, experience: s })}
              >
                {s}
              </button>
            ))}
          </div>
          <h3>Preferred difficulty</h3>
          <Select
            name="Preferred difficulty"
            options={["Any", ...levels.slice(0, 3)]}
            value={p.difficulty}
            set={(difficulty) => set({ ...p, difficulty })}
          />
        </>
      ) : (
        <>
          <p>
            {p.experience} · {p.skills.join(", ") || "All technologies"}
          </p>
          {chips("interests", interests)}
          <label>
            <input
              type="checkbox"
              checked={p.uncertain}
              onChange={() => set({ ...p, uncertain: !p.uncertain })}
            />{" "}
            Include uncertain opportunities
          </label>
        </>
      )}
      <div className="row spread my-6 wizardFoot">
        <button onClick={() => (step ? go(step - 1) : close())}>
          {step ? "Back" : "Skip"}
        </button>
        <button
          className="primary"
          onClick={() => (step === 2 ? save(p) : go(step + 1))}
        >
          {step === 2 ? "Show recommendations" : "Continue"}
          <ArrowRight />
        </button>
      </div>
      <button className="subtle" onClick={reset}>
        Reset local data
      </button>
    </Sheet>
  );
}

export function SkillOptions({
  profile: p,
  save,
}: {
  profile: Profile;
  save: (p: Profile) => void;
}) {
  return (
    <details className="learning">
      <summary>Preferred, learning and excluded skills</summary>
      {(["preferred", "learning", "avoid"] as const).map((field, index) => {
        const label = ["Prefer", "Learning", "Avoid"][index],
          selected = p[field] || [];
        return (
          <div key={field}>
            <h3>{label}</h3>
            <Select
              name={label + " technology"}
              options={[
                "Add technology",
                ...tech.filter((t) => !selected.includes(t)),
              ]}
              value="Add technology"
              set={(s) => {
                if (!tech.includes(s)) return;
                const next = { ...p };
                for (const f of ["preferred", "learning", "avoid"] as const)
                  next[f] =
                    f === field
                      ? [...selected, s]
                      : (p[f] || []).filter((x) => x !== s);
                save(next);
              }}
            />
            <div className="row wrap">
              {selected.map((t) => (
                <button
                  className="choice"
                  key={t}
                  onClick={() => save({ ...p, [field]: toggle(selected, t) })}
                >
                  {t} ×
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </details>
  );
}
