import {
  activation,
  analyticsAvailable,
  umamiAvailable,
  analyticsEnabled,
  captureTracking,
  issueLink,
  trackEvent,
} from "./analytics";
import { AnalyticsChoice } from "./AnalyticsChoice";
import { program } from "./program";
import { preference } from "./contribution";
import { LiveSync, overlay } from "./overlay";
import type { Verification } from "./verify";
import { matching, decode } from "./discovery";
import { Tools, ToolBar, useInbox } from "./Tools";
import { Filters, ActiveFilters, blank, sorts } from "./Filters";
import { Skyline, Overview, Sidebar, ProjectRadar } from "./Radar";
import {
  lazy,
  Suspense,
  useDeferredValue,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import {
  Radar,
  Compass,
  Star,
  X,
  Activity,
  AlertCircle,
  WandSparkles,
  Lightbulb,
  FolderGit2,
  Github,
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
  type Data,
  type Local,
  type Profile,
} from "./data";
import { priority, diversify } from "./diversity";
import { flags } from "./features";
import { rankIssue, types, scale } from "./score";
import { IssueCard } from "./issue";
import { Preferences, Sheet, Select } from "./controls";

const Projects = lazy(() => import("./Projects"));
const FirstIssue = lazy(() => import("./FirstIssue"));
const ProfileReview = lazy(() => import("./ProfileReview"));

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
function SearchBox({
  q,
  set,
  placeholder,
}: {
  q: string;
  set: (q: string) => void;
  placeholder: string;
}) {
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <div className="search row">
      <Search />
      <input
        type="search"
        aria-label="Search"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          set(e.target.value);
          window.clearTimeout(timer.current);
          if (analyticsEnabled() && e.target.value.trim()) {
            const track = captureTracking();
            timer.current = window.setTimeout(() => track("search_used"), 700);
          }
        }}
      />
      <kbd>/</kbd>
    </div>
  );
}
export default function App() {
  const [local, setLocal] = useState(restore),
    [data, setData] = useState<Data>(),
    [error, fail] = useState(false),
    [storage, warn] = useState(false);
  const [modal, setModal] = useState(""),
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
  const [setup, setSetup] = useState<Profile>();
  useEffect(() => {
    if (!["prefs", "first", "profile"].includes(modal)) setSetup(undefined);
  }, [modal]);
  const [suggestion, setSuggestion] = useState("");
  useEffect(() => {
    if (modal !== "prefs") setSuggestion("");
  }, [modal]);
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (
        e.isComposing ||
        (e.target instanceof HTMLElement &&
          (e.target.isContentEditable ||
            e.target.matches("input,select,textarea")))
      )
        return;
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        show("commands");
        return;
      }
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        document.querySelector("dialog[open]")
      )
        return;
      if (e.key === "/") {
        const search =
          document.querySelector<HTMLInputElement>(".search input");
        if (search) {
          e.preventDefault();
          search.focus();
          search.select();
        }
      }
      if (e.key === "j" || e.key === "k") {
        const titles = Array.from(
          document.querySelectorAll<HTMLButtonElement>("article .title"),
        );
        const index = titles.findIndex((t) => t === document.activeElement);
        const next =
          index < 0
            ? 0
            : Math.min(
                titles.length - 1,
                Math.max(0, index + (e.key === "j" ? 1 : -1)),
              );
        titles[next]?.focus({ preventScroll: true });
        titles[next]?.scrollIntoView?.({ block: "center" });
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, []);
  const [baseline, baselineSet] = useState(local.seen);
  const update = useCallback(
    (p: Partial<Local>) => setLocal((old) => ({ ...old, ...p })),
    [],
  );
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
    const params = new URLSearchParams(search);
    const shared = params.get("filters");
    if (shared !== null) {
      const parsed = decode(shared);
      set(parsed ?? blank);
      show(parsed ? "" : "badLink");
      more(20);
      window.scrollTo(0, 0);
      return;
    }
    const repo = params.get("repo");
    set({ ...blank, ...(repo ? { repo, status: [...statuses] } : {}) });
    show("");
    more(20);
    window.scrollTo(0, 0);
  }, [pathname, search]);
  const [checks, setChecks] = useState<Record<number, Verification>>({});
  const sync = useCallback(
    (id: number, result: Verification) =>
      setChecks((old) => ({ ...old, [id]: result })),
    [],
  );
  const indexed = useMemo(() => {
    const projects = new Map(data?.repos.map((p) => [p.id, p]));
    return (
      data?.issues.map((raw) => {
        const i = raw,
          p = projects.get(i.repo)!;
        const categories = types(i);
        const text = [
          i.title,
          i.preview ?? "",
          i.description.replace(/[`~>]/g, " "),
          p.project,
          p.full,
          ...p.skills,
          ...p.stack,
          ...i.labels,
          ...i.skills,
          ...categories,
          "#" + i.number,
        ]
          .join(" ")
          .toLowerCase();
        return {
          i,
          p,
          text,
          categories,
        };
      }) || []
    );
  }, [data]);
  const rows = useMemo(
    () =>
      indexed.map((r) => {
        const i = overlay(
          safe(r.i, data!.hours, data!.prHours),
          checks[r.i.id],
        );
        return {
          ...r,
          i,
          rank: rankIssue(i, r.p, profile, r.categories),
          change: changes(i, baseline),
        };
      }),
    [indexed, data, checks, profile, baseline, tick],
  );
  const [compare, choose] = useState<number[]>([]);
  function show(next: string) {
    if (next === "first") trackEvent("first_issue_started");
    if (next === "daily") trackEvent("daily_picks_opened");
    if (next === "compare" && compare.length >= 2)
      trackEvent("issues_compared", { issue_count: compare.length });
    setModal(next);
  }
  const toggleCompare = useCallback(
    (id: number) =>
      choose((ids) =>
        ids.includes(id)
          ? ids.filter((x) => x !== id)
          : ids.length < 3
            ? [...ids, id]
            : ids,
      ),
    [],
  );
  const inbox = useInbox(rows, local);
  const deferred = useDeferredValue(f);
  const q = deferred.q.trim().toLowerCase();

  const grouped = useMemo(() => {
    const ids = new Set<string>();
    const projects = new Map<number, typeof rows>();
    const counts = new Map<string, number>();
    for (const r of rows) {
      const group = projects.get(r.p.id) || [];
      ids.add(String(r.i.id));
      group.push(r);
      projects.set(r.p.id, group);
      for (const key of [r.i.status, r.i.difficulty])
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    return { projects, counts, ids };
  }, [rows]);
  const checked = useMemo(
    () =>
      data?.issues.reduce(
        (n, i) => n + Number(safe(i, data.hours, data.prHours).complete),
        0,
      ) ?? 0,
    [data, tick],
  );
  const pick = (repo: string) => {
    filter({ ...blank, repo, status: ["LIKELY_AVAILABLE"], quick: 2 });
    show("");
    window.scrollTo(0, 0);
  };
  const projectRadar = <ProjectRadar rows={rows} onPick={pick} />;

  const results = useMemo(() => {
    const f = deferred;
    if (page === 1 || page === 4) return [];
    const sorted = matching(rows, f, local, page).sort((a, b) => {
      let difference =
        priority(b, profile.prioritize) - priority(a, profile.prioritize);
      switch (f.sort) {
        case sorts[1]:
          difference = b.i.created.localeCompare(a.i.created);
          break;
        case sorts[2]:
          difference = b.i.updated.localeCompare(a.i.updated);
          break;
        case sorts[3]:
          difference = (a.i.competition ?? 1e6) - (b.i.competition ?? 1e6);
          break;
        case sorts[4]:
          difference = (b.i.verified || "").localeCompare(a.i.verified || "");
          break;
      }
      return (
        difference ||
        b.i.activity.localeCompare(a.i.activity) ||
        Number(b.i.complete) - Number(a.i.complete) ||
        a.i.id - b.i.id
      );
    });
    return !page && f.sort === sorts[0] && f.repo === blank.repo
      ? diversify(sorted, profile.prioritize)
      : sorted;
  }, [
    rows,
    q,
    page,
    deferred,
    page === 2 || deferred.quick === 6 ? local.bookmarks : null,
    page === 3 ? local.tracker : null,
    profile,
  ]);

  const picks = useMemo(() => {
    if (
      !flags.enableWorkspaceV2 ||
      page ||
      compact ||
      deferred.quick ||
      q ||
      deferred.sort !== sorts[0] ||
      deferred.repo !== blank.repo ||
      (!profile.skills.length && !profile.interests.length)
    )
      return [];
    const projects = new Set<number>();
    return results
      .slice(0, 10)
      .filter((r) => {
        if (
          !program(r.i).eligible ||
          !r.rank.specific.length ||
          !r.i.complete ||
          r.i.status !== "LIKELY_AVAILABLE" ||
          r.i.excluded ||
          r.rank.total < 55 ||
          projects.has(r.p.id)
        )
          return false;
        projects.add(r.p.id);
        return true;
      })
      .slice(0, 3);
  }, [results, page, compact, deferred, q, profile]);
  const coverage = data
    ? { ...data.coverage, checked, pending: rows.length - checked }
    : undefined;
  const repoNames = useMemo(
    () => data?.repos.map((p) => p.full).sort() || [],
    [data],
  );
  const filters = (
    <Filters
      f={f}
      filter={filter}
      profile={profile}
      show={show}
      setSuggestion={setSuggestion}
      repos={repoNames}
      counts={grouped.counts}
      simple={flags.enableAdvancedFilters && !!local.simple}
      mode={(simple) => update({ simple })}
      prioritize={() =>
        update({ profile: { ...profile, prioritize: !profile.prioritize } })
      }
    />
  );
  const ideaCount = useMemo(() => {
    if (!data) return 0;
    const unavailable = new Set(
      [...(data.coverage.unavailable ?? []), ...data.coverage.failed].map((x) =>
        x.toLowerCase(),
      ),
    );
    const now = Date.now();
    return data.repos.filter(
      (p) =>
        preference(p, now, unavailable.has(p.full.toLowerCase())).mode ===
        "IDEAS_WELCOME",
    ).length;
  }, [data, tick]);
  const projectsPage = page === 1;
  const ideasPage =
    projectsPage && new URLSearchParams(search).get("view") === "ideas";
  const switcher = (
    <div
      className="discoverySwitch"
      role="group"
      aria-label="Discover contributions"
    >
      <a href="#/" aria-current={!page ? "page" : undefined}>
        <CircleDot />
        Find issues
      </a>
      <a
        href="#/projects"
        aria-current={projectsPage && !ideasPage ? "page" : undefined}
        {...activation(() => {
          if (!projectsPage || ideasPage)
            trackEvent("project_discovery_opened", { source: "switch" });
        })}
      >
        <FolderGit2 />
        Explore projects
      </a>
      <a
        href="#/projects?view=ideas"
        aria-current={ideasPage ? "page" : undefined}
        {...activation(() => {
          if (!ideasPage)
            trackEvent("idea_projects_viewed", {
              source: "switch",
              result_count: ideaCount,
            });
        })}
      >
        <Lightbulb />
        Open to ideas
      </a>
    </div>
  );
  const updates = rows.filter((r) => r.change);
  const missing = Object.entries(
    page === 3 ? local.tracker : local.bookmarks,
  ).filter(([id]) => !grouped.ids.has(id));
  const exportData =
    "data:application/json;charset=utf-8," +
    encodeURIComponent(JSON.stringify(local.bookmarks, null, 2));
  let body: ReactNode;
  if (page === 4)
    body = (
      <div className="panel prose">
        <h2>How Radar works</h2>
        <p>
          Independent Season 7 project and issue discovery. Public GitHub
          snapshots are periodic. Check the{" "}
          <a href="https://www.swoc.in/projects">official project directory</a>{" "}
          and each project’s contribution rules. A program label never
          guarantees points.
        </p>
        <h3>Project guidance</h3>
        <p>
          Open to ideas requires an explicit public invitation. Check the quoted
          source in each project before starting work. Missing or expired
          guidance means the preference is unknown. Idea drafts stay in the open
          drawer until you close it.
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
          {scale()
            .names.map((name, k) => name + " · " + scale().caps[k])
            .join(", ")}
          . These are heuristic scores. By default we hide assigned, blocked,
          ongoing and linked issues. Select a status to include them.
        </p>
        <h3>Privacy</h3>
        <p>
          Preferences, bookmarks and tracker notes stay in this browser.
          {umamiAvailable &&
            "Umami receives page names by default without cookies. It can see your IP address and browser information. Decline analytics in Preferences to stop future counts. "}
          Optional Google Analytics uses cookies after opt-in to measure visits
          and feature use. It excludes search text, usernames and issue links.
          Change consent or reset local data in Preferences.{" "}
          {(flags.enableProfilePersonalization ||
            flags.enableLiveVerification) &&
            "Optional public lookups send the requested profile or issue path directly to GitHub only when you ask."}
        </p>
      </div>
    );
  else if (page === 1)
    body = data ? (
      <Suspense
        fallback={
          <div className="loading" role="status">
            Loading projects…
          </div>
        }
      >
        <Projects
          data={data}
          groups={grouped.projects}
          profile={profile}
          search={search}
          tick={tick}
          edit={() => show("prefs")}
          SearchBox={SearchBox}
        />
      </Suspense>
    ) : null;
  else
    body = (
      <div className={page === 0 ? "workspace" : ""}>
        {!page && <aside className="left">{filters}</aside>}
        <div className="min-w-0 feed">
          {!page && (
            <div className="mast">
              <Skyline />
              <div className="intro">
                <div className="season">
                  <span />
                  SWoC · Season 7
                </div>
                <h1>Find your next contribution.</h1>
                <p className="mastCopy">
                  {profile.skills.length ? (
                    <>
                      Your feed is personalized for{" "}
                      {profile.skills.slice(0, 3).join(", ")}
                      {profile.skills.length > 3
                        ? " +" + (profile.skills.length - 3)
                        : ""}
                      .{" "}
                      <button onClick={() => show("prefs")}>Edit skills</button>
                    </>
                  ) : (
                    "Discover issues, explore SWoC projects or bring your own idea."
                  )}
                </p>
                <div className="mastActions">
                  {flags.enableFirstContributionMode && (
                    <button
                      className="primary"
                      aria-haspopup="dialog"
                      onClick={() => show("first")}
                    >
                      <WandSparkles aria-hidden="true" /> Find my first issue
                    </button>
                  )}
                  <a
                    className="choice"
                    href="#/projects"
                    {...activation(() =>
                      trackEvent("project_discovery_opened", {
                        source: "home",
                      }),
                    )}
                  >
                    <FolderGit2 /> Explore projects
                  </a>
                  <a
                    className="ideaEntry"
                    href="#/projects?view=ideas"
                    {...activation(() =>
                      trackEvent("idea_projects_viewed", {
                        source: "home",
                        result_count: ideaCount,
                      }),
                    )}
                  >
                    <Lightbulb />
                    Bring your own idea
                  </a>
                </div>
                <div className="personalEntry row wrap">
                  {flags.enableProfilePersonalization && (
                    <button
                      aria-haspopup="dialog"
                      onClick={() => show("profile")}
                    >
                      <Github />
                      Personalize with GitHub
                    </button>
                  )}
                </div>
                {data && (
                  <div className="row metrics wrap">
                    <span>
                      <FolderGit2 />
                      {data.repos.length} projects
                    </span>
                    <span>
                      <CircleDot />
                      {rows.length.toLocaleString("en-US")} issues
                    </span>
                    <span className="mint">
                      <CheckCircle2 />
                      {grouped.counts.get("LIKELY_AVAILABLE") || 0} likely
                      available
                    </span>
                    {ideaCount > 0 && (
                      <span>
                        <Lightbulb />
                        {ideaCount} welcome ideas
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {!page && switcher}
          {!page && data && (
            <div className="miniTools row spread">
              <button className="refresh" onClick={() => show("coverage")}>
                <Clock3 />
                Updated {ago(data.at)} · {checked}/{rows.length} checked
              </button>
              <button onClick={() => show("radar")}>
                <Radar />
                Radar
              </button>
            </div>
          )}

          <div className="row">
            <SearchBox
              q={f.q}
              set={(q) => filter({ q })}
              placeholder="Search issues or #number…"
            />
            {!page && (
              <button className="mobileFilter" onClick={() => show("filter")}>
                <Filter /> Filters
              </button>
            )}
          </div>
          {!page && data && (
            <ToolBar inbox={inbox} show={show} count={compare.length} />
          )}
          {!page && !local.done && (
            <div className="mobileStart">
              <button onClick={() => show("prefs")}>
                <WandSparkles />{" "}
                {flags.enableProfilePersonalization
                  ? "Choose skills manually"
                  : "Personalize your feed"}
              </button>
              <button
                aria-label="Dismiss onboarding"
                onClick={() => update({ done: true })}
              >
                <X />
              </button>
            </div>
          )}
          {!page && (
            <div className="quick row">
              {quick.map((s, k) => {
                const Icon = glyphs[k];
                return (
                  <button
                    key={s}
                    title={s}
                    aria-label={s}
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
                    {
                      [
                        "Best matches",
                        "Beginner",
                        "Likely available",
                        "Today",
                        "Docs",
                        "Newly unassigned",
                        "Saved",
                      ][k]
                    }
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
                <a
                  href={r.url}
                  {...issueLink(page === 3 ? "tracker" : "saved", r.url)}
                >
                  {r.title}
                </a>
                <p>
                  {!data
                    ? "Inventory unavailable. Open the saved link to check its status."
                    : data?.closed[id]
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
          {!page && <ActiveFilters f={f} filter={filter} />}
          <div className="row spread listHead">
            <strong aria-live="polite">
              {results.length.toLocaleString("en-US")}{" "}
              {results.length === 1 ? "issue" : "issues"}
            </strong>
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
          {!!picks.length && (
            <div className="topPicks">
              <h2>
                <Sparkles />
                Top picks for you
              </h2>
              {picks.map((r) => (
                <div key={r.i.id}>
                  <p className="pickReason">
                    {r.rank.specific.join(", ")} · {r.i.difficulty} ·{" "}
                    {r.rank.parts[0]} skill points
                  </p>
                  <IssueCard
                    {...r}
                    local={local}
                    compact={false}
                    tracking={false}
                    origin="discover"
                    comparing={compare.includes(r.i.id)}
                    full={compare.length >= 3}
                    toggleCompare={toggleCompare}
                    update={update}
                  />
                </div>
              ))}
              {results.length > picks.length && <h3>More matches</h3>}
            </div>
          )}
          {results
            .slice(0, limit)
            .filter((r) => !picks.includes(r))
            .map((r) => (
              <IssueCard
                key={r.i.id}
                {...r}
                compact={compact}
                tracking={page === 3}
                origin={
                  page === 3
                    ? "tracker"
                    : page === 2 || deferred.quick === 6
                      ? "saved"
                      : "discover"
                }
                comparing={compare.includes(r.i.id)}
                full={compare.length >= 3}
                toggleCompare={toggleCompare}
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
          {results.length > limit && (
            <button className="primary more" onClick={() => more(limit + 20)}>
              Show more
            </button>
          )}
        </div>
        {!page && (
          <div className="right">
            {projectRadar}
            {data && (
              <Overview
                data={data}
                checked={checked}
                onOpen={() => show("coverage")}
              />
            )}
            <Sidebar local={local} />
          </div>
        )}
      </div>
    );
  return (
    <LiveSync.Provider value={sync}>
      <header>
        <div className="container row spread">
          <a href="#/" className="brand row">
            <Radar />
            <span>
              SWoC <em>Radar</em>
            </span>
          </a>
          <nav className="row">
            {nav.map((n, k) => {
              const Icon = symbols[k];
              return (
                <a
                  {...(k === 1 && page !== 1
                    ? activation(() =>
                        trackEvent("project_discovery_opened", {
                          source: "navigation",
                        }),
                      )
                    : {})}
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
            <a
              className="sourceCode"
              {...activation(() => trackEvent("star_github_clicked"))}
              aria-label="Star SWoC Radar on GitHub"
              aria-description={
                data?.coverage.stars === undefined
                  ? undefined
                  : data.coverage.stars + " stars at last refresh"
              }
              title="Star SWoC Radar on GitHub"
              href="https://github.com/EklavyPatel/SWoC-Radar"
              target="_blank"
              rel="noreferrer"
            >
              <Star aria-hidden="true" />
              <span>
                Star<span> on GitHub</span>
              </span>
              {data?.coverage.stars !== undefined && (
                <code
                  className="stars"
                  title={"Stars at refresh · " + ago(data.at)}
                >
                  {data.coverage.stars.toLocaleString("en-US")}
                </code>
              )}
            </a>
            <button
              aria-label="Switch theme"
              onClick={() => update({ light: !local.light })}
            >
              {local.light ? <Moon /> : <Sun />}
            </button>
            <button
              className="primary"
              aria-label="Preferences"
              onClick={() => show("prefs")}
            >
              <SlidersHorizontal />
              <span>Preferences</span>
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        {analyticsAvailable && <AnalyticsChoice pathname={pathname} />}
        {demo && (
          <div className="demo">
            Demonstration fixtures · Simulated GitHub data
          </div>
        )}
        {storage && (
          <p>Browser storage unavailable. Changes may not persist.</p>
        )}
        {page !== 0 && (
          <div className="hero">
            <h1>{nav[page]}</h1>
          </div>
        )}
        {data && days(data.at) * 24 >= data.hours && (
          <p className="notice">
            Snapshot expired. Check GitHub for current status.
          </p>
        )}
        {error && (
          <div className="errorBox">
            <AlertCircle />
            <div>
              <strong>Snapshot unavailable or invalid.</strong>
              <p>
                {navigator.onLine === false
                  ? "You’re offline. Reconnect to load fresh issues."
                  : "The published index couldn’t be verified. Try again in a moment."}{" "}
                Saved references and notes are still on this device.
              </p>
            </div>
            <button onClick={() => location.reload()}>
              <RotateCcw />
              Retry
            </button>
          </div>
        )}
        {!data && !error ? (
          <div className="loading" role="status">
            <Radar />
            Loading snapshot…{" "}
            {flags.enableWorkspaceV2 && (
              <span className="skeleton" aria-hidden="true" />
            )}
            <div />
            <div />
          </div>
        ) : (
          body
        )}
      </main>
      {!!compare.length && [0, 2, 3].includes(page) && (
        <div className="compareTray">
          <button onClick={() => show("compare")}>
            Compare {compare.length} / 3 <ArrowUpRight />
          </button>
          <button aria-label="Clear selection" onClick={() => choose([])}>
            <X />
          </button>
        </div>
      )}
      <footer className="container">
        Independent community tool for SWoC contributors. Availability is
        estimated from public GitHub information. Always confirm on GitHub
        before starting work.
      </footer>
      <Suspense fallback={<p role="status">Opening…</p>}>
        {flags.enableFirstContributionMode && modal === "first" && (
          <FirstIssue
            strict={f.swoc}
            rows={rows}
            local={setup ? { ...local, profile: setup } : local}
            update={update}
            close={() => show("")}
          />
        )}
        {flags.enableProfilePersonalization && modal === "profile" && (
          <Sheet
            title="Personalize with GitHub"
            close={() => show(setup ? "prefs" : "")}
          >
            <ProfileReview
              profile={setup ?? profile}
              save={(p) => {
                update({ profile: p, done: true });
                show("");
                filter(blank);
                location.hash = "/";
              }}
            />
          </Sheet>
        )}
      </Suspense>
      {modal === "prefs" && (
        <Preferences
          resume={!!local.draft}
          launch={(target, selection) => {
            setSetup(selection);
            show(target);
          }}
          profile={
            setup ??
            (suggestion
              ? {
                  ...profile,
                  skills: [...new Set([...profile.skills, suggestion])],
                }
              : profile)
          }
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
              try {
                localStorage.removeItem(key + "-recovery");
              } catch {
                warn(true);
              }
              setChecks({});
              setLocal(initial);
              choose([]);
              baselineSet(null);
              show("");
              filter(blank);
            }
          }}
        />
      )}
      <Tools
        key={modal}
        {...{
          modal,
          show,
          f,
          local,
          update,
          rows,
          inbox,
          compare,
          toggleCompare,
          choose,
          data,
          page,
        }}
        apply={(next) => {
          filter(next);
          show("");
          window.scrollTo(0, 0);
        }}
      />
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
              <a href={i.url} {...issueLink("other", i)}>
                {i.title}
              </a>{" "}
              · {change}
              {local.bookmarks[i.id] ? " · Saved" : ""}
            </p>
          ))}
        </Sheet>
      )}
      {modal === "radar" && (
        <Sheet title="Explore" close={() => show("")}>
          {projectRadar}
        </Sheet>
      )}
      {modal === "coverage" && data && coverage && (
        <Sheet title="Collection coverage" close={() => show("")}>
          <h3>
            <Activity />
            Latest collection
          </h3>
          {coverage.run && (
            <p>
              <a
                href={
                  "https://github.com/EklavyPatel/SWoC-Radar/actions/runs/" +
                  coverage.run.id
                }
                target="_blank"
                rel="noreferrer"
              >
                {
                  {
                    push: "Source update",
                    schedule: "Scheduled refresh",
                    workflow_dispatch: "Manual refresh",
                  }[coverage.run.event]
                }{" "}
                · View run <ArrowUpRight />
              </a>
            </p>
          )}
          {coverage.warning && <p>{coverage.warning}</p>}
          {!!coverage.unavailable?.length && (
            <p>
              GitHub returned 404 for {coverage.unavailable.join(", ")}. The
              collector will retry on the next directory refresh.
            </p>
          )}
          {!!coverage.failed.length && (
            <p>
              These projects could not be scanned. Their previous issues are
              marked stale and will be retried on the next run.
            </p>
          )}
          <p>
            Only fully checked issues can be marked likely available. The
            collector works through pending issues in batches.
          </p>
          <p>
            Scanned {coverage.scanned} of {coverage.discovered} discovered
            projects. Indexed {coverage.indexed} issues. Checked{" "}
            {coverage.checked} deeply. Awaiting analysis · {coverage.pending}.
          </p>
          {flags.enableImprovedCoverage && coverage.failuresByStage && (
            <p>
              At collection · {coverage.assigned} assigned ·{" "}
              {coverage.available} likely available · {coverage.expired} expired
              · {coverage.descriptionsPending} summaries awaiting refresh ·{" "}
              {coverage.cooling ?? 0} awaiting another check after repeated
              discrepancies.{" "}
              {Object.entries(coverage.failuresByStage)
                .map(([k, v]) => k + " failures · " + v)
                .join(", ")}
            </p>
          )}
          {flags.enableImprovedCoverage && coverage.attempts !== undefined && (
            <p>
              Last run · {coverage.attempts} checks attempted ·{" "}
              {coverage.reused} reused · {coverage.prRenewed} PR renewals ·{" "}
              {coverage.checkErrors} errors · {coverage.deferred} deferred ·{" "}
              {coverage.stale} stale. Stopped at {coverage.stopReason}.
            </p>
          )}
          <p>
            Failed inventory scans ·{" "}
            {coverage.failed.join(", ") || "None recorded"}
          </p>
          {data.repos.some((p) => !p.active) && (
            <p>
              Inactive or issues disabled ·{" "}
              {data.repos
                .filter((p) => !p.active)
                .map((p) => p.full)
                .join(", ")}
            </p>
          )}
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
    </LiveSync.Provider>
  );
}
