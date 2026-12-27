import { activation, trackEvent } from "./analytics";
import { memo, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Radar,
  Telescope,
  ChevronsRight,
  Keyboard,
  Bookmark,
  Columns3,
  CircleCheck,
  Clock3,
} from "lucide-react";
import type { Row } from "./issue";
import { ago, type Data, type Local } from "./data";

// A compact pixel landscape. The sky and foreground are deterministic across reloads.
export const Skyline = memo(function Skyline() {
  const stars = Array.from({ length: 115 }, (_, i) => [
    (i * 73 + i * i * 13) % 340,
    (i * 37 + i * i * 3) % 97,
  ]);
  function ridge(y: number, amplitude: number, phase: number) {
    return Array.from({ length: 173 }, (_, i) => {
      const h = Math.round(
        y +
          amplitude *
            (0.45 * Math.cos(i * 0.097 + phase) +
              0.22 * Math.sin(i * 0.23 + phase) +
              0.25 * Math.cos(i * 0.043) +
              0.12 * Math.cos(i * 1.35)),
      );
      return "H" + i * 2 + "V" + h;
    }).join("");
  }
  return (
    <svg
      className="skyline"
      viewBox="0 0 340 124"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <defs>
        <linearGradient id="night" x2="0" y2="1">
          <stop stopColor="#201d48" />
          <stop offset=".46" stopColor="#5544a4" />
          <stop offset=".72" stopColor="#b47bcb" />
          <stop offset="1" stopColor="#fba78f" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="#ffd8bc" stopOpacity=".7" />
          <stop offset="1" stopColor="#f89bc2" stopOpacity="0" />
        </radialGradient>
        <pattern id="screen" width="3" height="3" patternUnits="userSpaceOnUse">
          <path stroke="#100e27" opacity=".1" d="M0 1H3" />
        </pattern>
      </defs>
      <rect width="340" height="124" fill="url(#night)" />
      <circle cx="203" cy="68" r="73" fill="url(#halo)" />
      {stars.map(([x, y], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={i % 21 === 0 ? 2 : 1}
          height="1"
          fill="#fff6ff"
          opacity={i % 3 === 0 ? 0.95 : 0.44}
        />
      ))}
      <path
        fill="#fff8d2"
        d="M182 48h5v-4h6v-2h18v2h6v4h4v5h3v6h2v13h-2v6h-4v5h-38v-5h-4v-6h-2V59h2v-6h4z"
      />
      <path
        fill="#ffb692"
        d="M176 62h50v2h-50zM176 68h50v3h-50zM179 75h46v3h-46z"
      />
      <path
        fill="#ec9ec7"
        d="M120 56h23v-2h10v2h14v1h-47zM201 58h25v-2h13v-2h12v3h12v2h-62zM154 66h37v2h-37z"
      />
      <path
        stroke="#ffe7f7"
        d="M129 15v7m-3-4h6M302 27v7m-3-4h7M254 12v5m-2-2h5"
      />
      <path stroke="#efe2ff" d="M172 14l-19 12m-2 1-4 2" opacity=".8" />
      <path fill="#7256aa" d={"M0 78" + ridge(79, 13, 1) + "V124H0Z"} />
      <path fill="#423783" d={"M0 88" + ridge(87, 20, 4) + "V124H0Z"} />
      <path fill="#29235d" d={"M0 98" + ridge(103, 21, 2) + "V124H0Z"} />
      <g fill="#171637">
        {Array.from({ length: 55 }, (_, i) => {
          const h = ((i * 13) % 11) + 5;
          return (
            <path
              key={i}
              transform={
                "translate(" +
                i * 7 +
                " " +
                (109 + Math.round(7 * Math.sin(i * 0.2))) +
                ")"
              }
              d={"M0 0h-5l3-5h-2l4-" + h + " 4 " + h + "h-2l3 5z"}
            />
          );
        })}
      </g>
      <path
        fill="#15142e"
        d="M0 113h82v-6h36v3h36v5h49v-4h21v-6h16v-5h12v-4h26v-2h32v3h31v28H0Z"
      />
      <g transform="translate(273 74)" fill="#13132d">
        <path d="M-1-2h5l12 26h-5L1 5l-8 20h-5zM0 6h3v18H0zM-5-6h12v9H-5z" />
        <g transform="rotate(27)">
          <path d="M-26-15h29v3h9v3h8v5h-9v2H2v2h-28z" />
          <path d="M-29-17h5V2h-5zM15-11h6v9h-6z" />
          <path fill="#aba5fc" d="M-22-14h22v2h-22zM4-11h5v2H4z" />
          <path fill="#9a7bed" d="M-19-11h2v9h-2z" />
        </g>
      </g>
      <path
        fill="#252050"
        d="M229 110h14v-3h7v-3h19v-2h35v2h-18v3h-25v4h-9v3h-23z"
      />
      <path
        fill="#111128"
        d="M330 56l-5 14h2l-6 12h4l-8 14h9v13h6V96h9l-7-14h4l-6-12h2z"
      />
      <rect width="340" height="124" fill="url(#screen)" />
    </svg>
  );
});

export function Mark({ name }: { name: string }) {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  const color = [
    "#71dcce",
    "#c2adff",
    "#8dbdff",
    "#ffb782",
    "#f899cc",
    "#99de99",
  ][Math.abs(hash) % 6];
  return (
    <svg viewBox="0 0 9 9" aria-hidden className="mark" style={{ color }}>
      <rect width="9" height="9" rx="2" fill={color} opacity=".14" />
      {[0, 1, 2, 3, 4, 5, 6].map((y) =>
        [0, 1, 2, 3].map((x) =>
          (hash >>> (x + y * 4)) & 1 ? (
            <path
              key={x + "-" + y}
              fill="currentColor"
              d={
                "M" +
                (1 + x) +
                " " +
                (1 + y) +
                "h1v1h-1zM" +
                (7 - x) +
                " " +
                (1 + y) +
                "h1v1h-1z"
              }
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

export function ProjectRadar({
  rows,
  onPick,
}: {
  rows: Row[];
  onPick: (repo: string) => void;
}) {
  const [focused, focus] = useState<number | null>(null);
  const projects = useMemo(() => {
    const groups = new Map<
      number,
      { name: string; id: number; count: number }
    >();
    for (const { i, p } of rows) {
      if (i.status !== "LIKELY_AVAILABLE") continue;
      const entry = groups.get(p.id) || { name: p.full, id: p.id, count: 0 };
      entry.count++;
      groups.set(p.id, entry);
    }
    return [...groups.values()]
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);
  }, [rows]);
  const active = projects.find((x) => x.id === focused) || projects[0];
  return (
    <div className="radarBox">
      <h2>
        <Radar />
        Project radar
      </h2>
      <p>Ranked by likely available issues</p>
      {active ? (
        <>
          <div className="radarChart">
            <div className="dial">
              <div className="sweep" />
              <b />
            </div>
            {projects.map(({ name, id, count }, k) => {
              const [x, y] = [
                [40, 30],
                [72, 37],
                [58, 71],
                [22, 62],
                [81, 64],
              ][k];
              return (
                <button
                  key={id}
                  aria-label={name + " · " + count + " likely available"}
                  className={"blip " + (active.id === id ? "locked" : "")}
                  style={{
                    left: "calc(50% + " + (x - 50) * 2.05 + "px)",
                    top: y + "%",
                  }}
                  onFocus={() => focus(id)}
                  onMouseEnter={() => focus(id)}
                  onClick={() => onPick(name)}
                >
                  <i />
                </button>
              );
            })}
            <button className="callout" onClick={() => onPick(active.name)}>
              {active.name.split("/")[1]} <ArrowUpRight />
            </button>
          </div>
          <div className="radarList">
            {projects.map(({ name, id, count }) => (
              <button
                className={active.id === id ? "selected" : ""}
                key={id}
                title={name}
                onFocus={() => focus(id)}
                onMouseEnter={() => focus(id)}
                onClick={() => onPick(name)}
              >
                <Mark name={name} />
                <span>{name.split("/")[1]}</span>
                <code>{count}</code>
                <ChevronsRight />
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          No projects with fresh availability evidence. Check coverage for
          details.
        </p>
      )}
      <a
        href="#/projects"
        {...activation(() =>
          trackEvent("project_discovery_opened", { source: "navigation" }),
        )}
      >
        Explore all projects <ArrowUpRight />
      </a>
    </div>
  );
}

export function Overview({
  data,
  checked,
  onOpen,
}: {
  data: Data;
  checked: number;
  onOpen: () => void;
}) {
  const warning =
    checked < data.issues.length ||
    data.coverage.warning ||
    data.coverage.failed.length ||
    data.coverage.unavailable?.length;
  return (
    <button className="overview" onClick={onOpen}>
      <strong>
        <CircleCheck />
        Evidence coverage <ArrowUpRight />
      </strong>
      <span>
        <b>{checked.toLocaleString("en-US")}</b> /{" "}
        {data.issues.length.toLocaleString("en-US")} deeply checked
      </span>
      <progress value={checked} max={data.issues.length || 1} />
      <span>
        <Clock3 />
        Refreshed {ago(data.at)}
      </span>
      {!!warning && <small>Partial coverage · View details</small>}
    </button>
  );
}
export function Sidebar({ local }: { local: Local }) {
  return (
    <>
      <div className="toolbox">
        <h3>
          <Telescope />
          Your workspace
        </h3>
        <a href="#/saved">
          <Bookmark />
          Saved issues <code>{Object.keys(local.bookmarks).length}</code>
        </a>
        <a href="#/tracker">
          <Columns3 />
          Tracker <code>{Object.keys(local.tracker).length}</code>
        </a>
      </div>
      <div className="toolbox keys">
        <h3>
          <Keyboard />
          Shortcuts
        </h3>
        <div>
          Search issues <kbd>/</kbd>
        </div>
        <div>
          Next or previous issue <kbd>J</kbd>
          <kbd>K</kbd>
        </div>
        <div>
          Open focused issue <kbd>Enter</kbd>
        </div>
      </div>
    </>
  );
}
