import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { X, Check, ArrowRight } from "lucide-react";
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
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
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
  profile,
  save,
  close,
  reset,
}: {
  profile: Profile;
  save: (p: Profile) => void;
  close: () => void;
  reset: () => void;
}) {
  const [p, set] = useState(profile),
    [step, go] = useState(0);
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
      <p>Step {step + 1} of 3 · Stored on this device</p>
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
        chips("skills", tech)
      ) : step === 1 ? (
        <>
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
      <div className="row spread my-6">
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
