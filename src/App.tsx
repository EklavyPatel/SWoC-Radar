import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import {
  Radar,
  Compass,
  FolderGit2,
  Bookmark,
  Columns3,
  Info,
  SlidersHorizontal,
  Sun,
  Moon,
  Search,
  Clock3,
  CheckCircle2,
  Filter,
  LayoutList,
  Rows3,
  Sparkles,
  BookOpen,
  Leaf,
  CalendarDays,
  UserRoundMinus,
  Download,
  CircleDot,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import {
  restore,
  initial,
  load,
  demo,
  key,
  safe,
  days,
  ago,
  changes,
  statuses,
  levels,
  interests,
  tech,
  label,
  type Data,
  type Local,
} from "./data";
import { score, types } from "./score";
import { IssueCard, icons } from "./issue";
import { Preferences, Sheet, Select, toggle } from "./controls";

const nav = ["Discover", "Projects", "Saved", "Tracker", "About"],
  symbols = [Compass, FolderGit2, Bookmark, Columns3, Info];
const quick = [
  "Best matches",
  "Beginner friendly",
  "Likely available",
  "New today",
  "Documentation",
  "Newly unassigned",
  "Saved",
];
const glyphs = [
  Sparkles,
  Leaf,
  CheckCircle2,
  CalendarDays,
  BookOpen,
  UserRoundMinus,
  Bookmark,
];
const sorts = [
  "Best match",
  "Newest first",
  "Recently updated",
  "Lowest competition",
  "Recently verified",
];
const dates = ["Any time", "Today", "Past week", "Past month"];
const blank = {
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
  clear: false,
  removed: false,
  complete: false,
  min: 0,
};
function inRange(t: string, d: string) {
  return !dates.indexOf(d) || days(t) < [0, 1, 7, 30][dates.indexOf(d)];
}
function SearchBox({
  q,
  set,
  placeholder,
}: {
  q: string;
  set: (q: string) => void;
  placeholder: string;
}) {
  return (
    <div className="search row">
      <Search />
      <input
        type="search"
        aria-label="Search"
        value={q}
        placeholder={placeholder}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
function RadarArt() {
  return (
    <svg className="scope" viewBox="0 0 420 190" aria-hidden>
      <defs>
        <pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="currentColor" opacity=".32" />
        </pattern>
        <linearGradient id="beam">
          <stop stopColor="currentColor" stopOpacity=".02" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".28" />
        </linearGradient>
      </defs>
      <rect width="420" height="190" fill="url(#dots)" />
      <g transform="translate(227 128)" fill="none" stroke="currentColor">
        {[34, 65, 98, 132, 168].map((n) => (
          <circle key={n} r={n} opacity=".28" />
        ))}
        <circle r="114" strokeDasharray="1 6" strokeWidth="4" opacity=".3" />
        <path
          d="M-212 0H212M0-150V110M-130 -130L120 120M-100 100L140 -140"
          opacity=".18"
        />
        <path
          d="M0 0L18 -131A132 132 0 0 1 112 -70Z"
          stroke="none"
          fill="url(#beam)"
        />
        <path d="M0 0L112 -70" strokeWidth="1.4" />
        {[
          [0, 0],
          [70, -44],
          [-60, -24],
          [95, 22],
          [-85, 49],
          [24, -94],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="8" opacity=".2" fill="currentColor" />
            <circle cx={x} cy={y} r="3.3" fill="currentColor" />
          </g>
        ))}
      </g>
    </svg>
  );
}
export default function App() {
  const [local, setLocal] = useState(restore),
    [data, setData] = useState<Data>(),
    [error, fail] = useState(false),
    [storage, warn] = useState(false);
  const [modal, show] = useState(""),
    [f, set] = useState(blank),
    [compact, view] = useState(false),
    [limit, more] = useState(20),
    [tick, clock] = useState(0);
  const { pathname, search } = useLocation();
  const page = Math.max(
    0,
    nav.findIndex((s) => "/" + s.toLowerCase() === pathname),
  );
  const profile = local.profile;
  const [baseline, baselineSet] = useState(local.seen);
  function update(p: Partial<Local>) {
    setLocal((old) => ({ ...old, ...p }));
  }
  function filter(p: Partial<typeof blank>) {
    set((old) => ({ ...old, ...p }));
    more(20);
  }
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(local));
    } catch {
      warn(true);
    }
    document.documentElement.classList.toggle("light", local.light);
  }, [local]);
  useEffect(() => {
    load()
      .then((d) => {
        setData(d);
        setLocal((old) => ({
          ...old,
          seen: {
            at: d.at,
            ids: Object.fromEntries(
              d.issues.map((i) => [
                i.id,
                i.complete || (!i.stale && i.assignees.length)
                  ? i.status
                  : old.seen?.ids[i.id] || "pending",
              ]),
            ),
          },
        }));
      })
      .catch(() => fail(true));
    const timer = setInterval(() => clock((t) => t + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const repo = new URLSearchParams(search).get("repo");
    set({ ...blank, ...(repo ? { repo, status: [...statuses] } : {}) });
    show("");
    more(20);
    window.scrollTo(0, 0);
  }, [pathname, search]);
  const rows = useMemo(() => {
    const projects = new Map(data?.repos.map((p) => [p.id, p]));
    return (
      data?.issues.map((raw) => {
        const i = safe(raw, data.hours),
          p = projects.get(i.repo)!;
        const text = [
          i.title,
          i.description,
          p.project,
          p.full,
          ...p.skills,
          ...p.stack,
          ...i.labels,
          ...i.skills,
          ...types(i),
          "#" + i.number,
        ]
          .join(" ")
          .toLowerCase();
        return {
          i,
          p,
          text,
          rank: score(i, p, profile),
          change: changes(i, baseline),
        };
      }) || []
    );
    // Time-sensitive evidence and freshness are recomputed every minute.
  }, [data, profile, baseline, tick]);
  const q = f.q.trim().toLowerCase();
  const results = useMemo(
    () =>
      rows
        .filter(({ i, p, rank, text }) => {
          if (!text.includes(q)) return false;
          if (page === 2) return !!local.bookmarks[i.id];
          if (page === 3) return !!local.tracker[i.id];
          const removed = !!i.unassigned && days(i.unassigned) < 7;
          if (
            ![
              true,
              i.difficulty === "Beginner",
              i.status === "LIKELY_AVAILABLE",
              days(i.created) < 1,
              types(i).includes("Documentation"),
              removed,
              !!local.bookmarks[i.id],
            ][f.quick]
          )
            return false;
          if (
            f.status.length
              ? !f.status.includes(i.status)
              : f.quick !== 6 &&
                !statuses.slice(0, 2).includes(i.status) &&
                !(profile.uncertain && i.status === "UNKNOWN")
          )
            return false;
          return (
            (!f.level.length || f.level.includes(i.difficulty)) &&
            (!f.mine ||
              [...i.skills, ...p.skills].some((s) =>
                profile.skills.includes(s),
              )) &&
            (!f.swoc || (!!i.program.length && !i.excluded)) &&
            (!f.clear || i.competition === 0) &&
            (!f.removed || removed) &&
            (!f.complete || i.complete) &&
            rank.total >= f.min &&
            (!f.repo.startsWith("All ") ? f.repo === p.full : true) &&
            (f.skill === blank.skill ||
              [...p.skills, ...i.skills].includes(f.skill)) &&
            (f.kind === blank.kind || types(i).includes(f.kind)) &&
            inRange(i.created, f.created) &&
            inRange(i.updated, f.updated)
          );
        })
        .sort((a, b) => {
          const order = [
            b.rank.total - a.rank.total,
            b.i.created.localeCompare(a.i.created),
            b.i.updated.localeCompare(a.i.updated),
            (a.i.competition ?? 1e6) - (b.i.competition ?? 1e6),
            (b.i.verified || "").localeCompare(a.i.verified || ""),
          ];
          return (
            order[sorts.indexOf(f.sort)] ||
            b.i.activity.localeCompare(a.i.activity) ||
            Number(b.i.complete) - Number(a.i.complete) ||
            a.i.id - b.i.id
          );
        }),
    [rows, q, page, f, local.bookmarks, local.tracker, profile],
  );
  const checked = rows.filter((r) => r.i.complete).length;
  const coverage = data
    ? { ...data.coverage, checked, pending: rows.length - checked }
    : undefined;
  const filters = (
    <>
      <div className="row spread">
        <h2>
          <Filter />
          Filters
        </h2>
        <button className="mint" onClick={() => filter(blank)}>
          Clear filters
        </button>
      </div>
      <section>
        <h3>
          My skills <button onClick={() => show("prefs")}>Edit</button>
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
          <button className="dashed" onClick={() => show("prefs")}>
            + Select your skills
          </button>
        )}
      </section>
      <section>
        <h3>Difficulty</h3>
        {levels.map((x) => (
          <label key={x}>
            <input
              type="checkbox"
              checked={f.level.includes(x)}
              onChange={() => filter({ level: toggle(f.level, x) })}
            />
            {x}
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
                onChange={() => filter({ status: toggle(f.status, x) })}
              />
              <Icon className={"s" + k} />
              {label(x)}
            </label>
          );
        })}
        <button
          className="mint"
          onClick={() =>
            filter({ status: f.status.length ? [] : [...statuses] })
          }
        >
          {f.status.length ? "Use defaults" : "Include all statuses"}
        </button>
      </section>
      <section>
        {(
          [
            ["skill", "Technology", [blank.skill, ...tech]],
            [
              "repo",
              "Repository",
              [blank.repo, ...(data?.repos.map((p) => p.full).sort() || [])],
            ],
            ["kind", "Issue type", [blank.kind, ...interests]],
            ["created", "Created", dates],
            ["updated", "Updated", dates],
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
            ["swoc", "SWoC-labelled only"],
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
  );
  const projects = data?.repos.filter(
    (p) =>
      [p.project, p.full, p.description, ...p.skills, ...p.stack]
        .join(" ")
        .toLowerCase()
        .includes(q) &&
      (f.skill === blank.skill || p.skills.includes(f.skill)),
  );
  const updates = rows.filter((r) => r.change);
  const missing = Object.entries(
    page === 3 ? local.tracker : local.bookmarks,
  ).filter(([id]) => !rows.some((r) => String(r.i.id) === id));
  const exportData =
    "data:application/json;charset=utf-8," +
    encodeURIComponent(JSON.stringify(local.bookmarks, null, 2));
  let body: ReactNode;
  if (page === 4)
    body = (
      <div className="panel prose">
        <h2>How Radar works</h2>
        <p>
          Independent Season 7 issue discovery. Public GitHub snapshots are
          periodic. Check the{" "}
          <a href="https://www.swoc.in/projects">official project directory</a>{" "}
          and each project’s contribution rules. A program label never
          guarantees points.
        </p>
        <h3>What the signals mean</h3>
        <p>
          We check assignments, blocking labels, recent English comments and
          cross-referenced pull requests. Requests show interest for seven days.
          Work claims count for fourteen. An explicit closing reference on a
          verified open PR is stronger than a mention. Missing checks leave
          uncertainty.
        </p>
        <h3>Personalized ranking</h3>
        <p>
          Up to 35 points for skills and interests, 25 for difficulty, 20 for
          availability, 10 for freshness, 5 for clarity and 5 for low
          competition. These are heuristic scores. By default we hide assigned,
          blocked, ongoing and linked issues. Select a status to include them.
        </p>
        <h3>Privacy</h3>
        <p>
          Preferences, bookmarks and tracker notes stay in this browser. No
          account or analytics. Reset local data from Preferences.
        </p>
      </div>
    );
  else if (page === 1)
    body = (
      <>
        <div className="projectTools">
          <SearchBox
            q={f.q}
            set={(q) => filter({ q })}
            placeholder="Search projects"
          />
          <Select
            name="Technology"
            options={[blank.skill, ...tech]}
            value={f.skill}
            set={(skill) => filter({ skill })}
          />
        </div>
        <div className="projects">
          {projects?.slice(0, limit).map((p) => {
            const issues = rows.filter((r) => r.p.id === p.id);
            return (
              <div key={p.id} className="panel">
                <h2>{p.project}</h2>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {p.full} ↗
                </a>
                <p>{p.description}</p>
                <div className="row wrap tags">
                  {[...new Set([...p.stack, ...p.skills])].map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                </div>
                <p>
                  {issues.length} indexed ·{" "}
                  {issues.filter((r) => r.i.difficulty === "Beginner").length}{" "}
                  beginner ·{" "}
                  {
                    issues.filter((r) => r.i.status === "LIKELY_AVAILABLE")
                      .length
                  }{" "}
                  likely available ·{" "}
                  {issues.filter((r) => !r.i.complete).length} unchecked
                </p>
                <p>
                  {p.active ? "Last scan " + ago(p.scanned) : "Inactive"} ·{" "}
                  {p.source}
                </p>
                <div className="row wrap">
                  <a
                    className="primary"
                    href={"#/?repo=" + encodeURIComponent(p.full)}
                  >
                    View issues <ArrowUpRight />
                  </a>
                  {p.official && <a href={p.official}>Directory</a>}
                </div>
              </div>
            );
          })}
        </div>
        {!projects?.length && <p>No projects found.</p>}
      </>
    );
  else
    body = (
      <div className={page === 0 ? "workspace" : ""}>
        {!page && <aside>{filters}</aside>}
        <div className="min-w-0">
          <div className="row">
            <SearchBox
              q={f.q}
              set={(q) => filter({ q })}
              placeholder="Search issues, repos, skills…"
            />
            {!page && (
              <button className="mobileFilter" onClick={() => show("filter")}>
                <Filter /> Filters
              </button>
            )}
          </div>
          {!page && (
            <div className="quick row">
              {quick.map((s, k) => {
                const Icon = glyphs[k];
                return (
                  <button
                    key={s}
                    aria-pressed={f.quick === k}
                    onClick={() =>
                      filter({
                        quick: k,
                        ...(k === 0
                          ? { sort: sorts[0], status: [] }
                          : k === 2
                            ? { status: ["LIKELY_AVAILABLE"] }
                            : f.quick === 2
                              ? { status: [] }
                              : {}),
                      })
                    }
                  >
                    <Icon />
                    {s}
                  </button>
                );
              })}
            </div>
          )}
          {page === 2 && (
            <a
              className="row my-4"
              download="swoc-bookmarks.json"
              href={exportData}
            >
              <Download />
              Export saved issues
            </a>
          )}
          {page === 3 && (
            <p>
              Personal stages and notes are private to this browser. They do not
              update GitHub.
            </p>
          )}
          {!page && updates.length > 0 && (
            <div className="row spread">
              <button className="mint" onClick={() => show("changes")}>
                {updates.length} updates since last visit
              </button>
              <button onClick={() => baselineSet(local.seen)}>Mark seen</button>
            </div>
          )}
          {page >= 2 &&
            missing.map(([id, r]) => (
              <div className="panel my-3" key={id}>
                <a href={r.url}>{r.title}</a>
                <p>
                  {data?.closed[id]
                    ? "Confirmed closed"
                    : "Missing from this inventory. Check GitHub."}
                </p>
                {local.tracker[id]?.note}
                <button
                  onClick={() => {
                    const k = page === 3 ? "tracker" : "bookmarks";
                    update({
                      [k]: Object.fromEntries(
                        Object.entries(local[k]).filter(([n]) => n !== id),
                      ),
                    });
                  }}
                >
                  Remove
                </button>
              </div>
            ))}
          <div className="row spread listHead">
            <strong>{results.length} issues</strong>
            <div className="row">
              <Select
                name="Sort"
                options={sorts}
                set={(sort) => filter({ sort })}
                value={f.sort}
              />
              <div className="row switch">
                <button
                  aria-label="Cards"
                  aria-pressed={!compact}
                  onClick={() => view(false)}
                >
                  <LayoutList />
                </button>
                <button
                  aria-label="Compact list"
                  aria-pressed={compact}
                  onClick={() => view(true)}
                >
                  <Rows3 />
                </button>
              </div>
            </div>
          </div>
          {results.slice(0, limit).map((r) => (
            <IssueCard
              key={r.i.id}
              {...r}
              compact={compact}
              tracking={page === 3}
              local={local}
              update={update}
            />
          ))}
          {!results.length && (
            <div className="panel empty">
              <CircleDot />
              <h2>
                {!data
                  ? "No snapshot loaded"
                  : page === 2
                    ? "No saved matches"
                    : page === 3
                      ? "No tracked matches"
                      : "No matching issues"}
              </h2>
              <p>
                {!data
                  ? "Run the collector or retry when connected."
                  : page
                    ? "Open an issue in Discover to get started."
                    : "Adjust your filters or include all statuses."}
              </p>
              {page ? (
                <a href="#/">Discover issues</a>
              ) : (
                <button
                  className="mint"
                  onClick={() => filter({ ...blank, status: [...statuses] })}
                >
                  Show all indexed issues
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  return (
    <>
      <header>
        <div className="container row spread">
          <a href="#/" className="brand row">
            <Radar />
            SWoC Radar
          </a>
          <nav className="row">
            {nav.map((n, k) => {
              const Icon = symbols[k];
              return (
                <a
                  href={k ? "#/" + n.toLowerCase() : "#/"}
                  key={n}
                  aria-current={page === k ? "page" : undefined}
                >
                  <Icon />
                  {n}
                </a>
              );
            })}
          </nav>
          <div className="row">
            <button
              aria-label="Switch theme"
              onClick={() => update({ light: !local.light })}
            >
              {local.light ? <Moon /> : <Sun />}
            </button>
            <button className="primary" onClick={() => show("prefs")}>
              <SlidersHorizontal />
              Preferences
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        {demo && (
          <div className="demo">
            Demonstration fixtures · Simulated GitHub data
          </div>
        )}
        {storage && (
          <p>Browser storage unavailable. Changes may not persist.</p>
        )}
        <div className="hero">
          {!page && <RadarArt />}
          <h1>{page ? nav[page] : "Find your next contribution."}</h1>
          {data && coverage && (
            <>
              <div className="row wrap metrics">
                <span>
                  <FolderGit2 />
                  {data.repos.length} repositories
                </span>
                <span>
                  <CircleDot />
                  {rows.length} issues
                </span>
                <span className="mint">
                  <CheckCircle2 />
                  {
                    rows.filter((r) => r.i.status === "LIKELY_AVAILABLE").length
                  }{" "}
                  likely available
                </span>
              </div>
              <button className="refresh" onClick={() => show("coverage")}>
                <Clock3 />
                Updated {ago(data.at)} · {coverage.checked}/{rows.length} deeply
                checked · Coverage ↗
              </button>
            </>
          )}
        </div>
        {coverage?.warning && (
          <button className="notice" onClick={() => show("coverage")}>
            {coverage.warning}
          </button>
        )}
        {data && days(data.at) * 24 >= data.hours && (
          <p className="notice">
            Snapshot expired. Check GitHub for current status.
          </p>
        )}
        {error && (
          <p className="notice">
            Snapshot unavailable or invalid.{" "}
            <button onClick={() => location.reload()}>
              <RotateCcw />
              Retry
            </button>
          </p>
        )}
        {!data && !error ? <p role="status">Loading snapshot…</p> : body}
        {(page === 1 ? projects?.length || 0 : results.length) > limit &&
          page !== 4 && (
            <button className="primary my-4" onClick={() => more(limit + 20)}>
              Show more
            </button>
          )}
      </main>
      <footer className="container">
        Independent community tool for SWoC contributors. Availability is
        estimated from public GitHub information. Always confirm on GitHub
        before starting work.
      </footer>
      {modal === "prefs" && (
        <Preferences
          profile={profile}
          close={() => {
            show("");
            update({ done: true });
          }}
          save={(profile) => {
            update({ profile, done: true });
            filter(blank);
            show("");
            location.hash = "/";
          }}
          reset={() => {
            if (confirm("Remove all preferences, saved issues and notes?")) {
              setLocal(initial);
              baselineSet(null);
              show("");
              filter(blank);
            }
          }}
        />
      )}
      {modal === "filter" && (
        <Sheet title="Discovery filters" close={() => show("")}>
          {filters}
          <button className="primary sticky bottom-2" onClick={() => show("")}>
            Show {results.length} issues
          </button>
        </Sheet>
      )}
      {modal === "changes" && (
        <Sheet title="Since your last visit" close={() => show("")}>
          {updates.map(({ i, change }) => (
            <p key={i.id}>
              <a href={i.url}>{i.title}</a> · {change}
              {local.bookmarks[i.id] ? " · Saved" : ""}
            </p>
          ))}
        </Sheet>
      )}
      {modal === "coverage" && data && coverage && (
        <Sheet title="Collection coverage" close={() => show("")}>
          <p>{coverage.warning}</p>
          <p>
            Scanned {coverage.scanned} of {coverage.discovered} discovered
            projects. Indexed {coverage.indexed} issues. Checked{" "}
            {coverage.checked} deeply. Awaiting analysis · {coverage.pending}.
          </p>
          <p>
            Failed repositories ·{" "}
            {coverage.failed.join(", ") || "None recorded"}
          </p>
          <p>Refreshed {new Date(data.at).toLocaleString()}</p>
          <p>
            Last complete collection ·{" "}
            {coverage.lastComplete || "None recorded"}
          </p>
          <p>
            {coverage.requests} GitHub requests. Always confirm on GitHub before
            starting work.
          </p>
        </Sheet>
      )}
    </>
  );
}
