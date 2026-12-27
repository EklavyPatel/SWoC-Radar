import { useMemo, useState, type ComponentType } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  Lightbulb,
  FolderGit2,
  SlidersHorizontal,
  Sparkles,
  ArrowRight,
  CircleDot,
} from "lucide-react";
import { activation, trackEvent } from "./analytics";
import { type Data, type Profile, type Issue, ago } from "./data";
import { Select } from "./controls";
import { labels, repositoryLink } from "./contribution";
import {
  projectView,
  views,
  defaults,
  discoverProjects,
  distinct,
  sorts,
  hasSkills,
  recommendProject,
  worthExploring,
  technologies,
  type Candidate,
} from "./projectDiscovery";
import ProjectDetails, { projectParams, guideFor } from "./ProjectDetails";
import { responseRate } from "./Responses";

const activity = [
  "Pushed within 30 days",
  "Older activity",
  "Activity unknown",
  "Inactive",
  "Unavailable",
];
function options(values: (string | undefined)[]) {
  return [...new Set(values.filter((x): x is string => !!x))].sort((a, b) =>
    a.localeCompare(b),
  );
}
export default function Projects({
  data,
  groups,
  profile,
  search,
  edit,
  SearchBox,
  tick,
}: {
  data: Data;
  groups: Map<number, { i: Issue }[]>;
  profile: Profile;
  search: string;
  edit: () => void;
  tick: number;
  SearchBox: ComponentType<{
    q: string;
    set: (s: string) => void;
    placeholder: string;
  }>;
}) {
  const view = projectView(search);
  const [f, change] = useState(defaults),
    [expanded, expand] = useState(false),
    [limit, more] = useState(20);
  const [selected, select] = useState<{ id: number; proposal: boolean }>();
  const [day] = useState(() => new Date().toISOString().slice(0, 10));
  const personalized = hasSkills(profile);
  const choices = useMemo(
    () => ({
      technology: options(distinct(data.repos.flatMap(technologies))),
      language: options(data.repos.map((p) => p.language)),
      category: options(data.repos.map((p) => p.category)),
      preference: Object.values(labels),
      activity,
      sort: sorts,
    }),
    [data],
  );
  const unavailable = data.coverage.unavailable ?? [];
  const items = useMemo(() => {
    const now = Date.now();
    const unavailable = new Set(
      [...(data.coverage.unavailable ?? []), ...data.coverage.failed].map((x) =>
        x.toLowerCase(),
      ),
    );
    return data.repos.map((p) =>
      recommendProject(
        p,
        profile,
        (groups.get(p.id) ?? []).map((r) => r.i),
        now,
        day,
        unavailable.has(p.full.toLowerCase()),
      ),
    );
  }, [data, groups, profile, day, tick]);
  const results = useMemo(
    () => discoverProjects(items, view, f, personalized),
    [items, view, f, personalized],
  );
  const gems = useMemo(
    () =>
      view === "all" &&
      Object.entries(defaults).every(
        ([key, value]) => f[key as keyof typeof f] === value,
      )
        ? worthExploring(results, personalized)
        : [],
    [results, view, f, personalized],
  );
  const detail = items.find((r) => r.p.id === selected?.id);
  const unlisted = unavailable.filter(
    (name) =>
      !data.repos.some((p) => p.full.toLowerCase() === name.toLowerCase()),
  );
  const filter = (key: keyof typeof f, value: string) => {
    change((old) => ({ ...old, [key]: value }));
    more(20);
  };
  const reset = () => {
    change(defaults);
    more(20);
  };
  function open(
    r: Candidate,
    source: "directory" | "recommendations" | "worth_exploring" | "ideas",
    proposal = false,
  ) {
    select({ id: r.p.id, proposal });
    const params = projectParams(r, source);
    trackEvent("project_details_opened", params);
    if (source === "recommendations" || source === "worth_exploring")
      trackEvent("project_recommendation_clicked", params);
  }
  const from =
    view === "skills"
      ? "recommendations"
      : view === "ideas"
        ? "ideas"
        : "directory";
  const filtered = Object.keys(choices).filter(
    (k) => f[k as keyof typeof f] !== defaults[k as keyof typeof f],
  ).length;
  return (
    <section className="directory" aria-label="Project discovery">
      <div className="projectViews" role="group" aria-label="Project views">
        {Object.entries(views).map(([key, name], i) => {
          const Icon = [FolderGit2, Sparkles, Lightbulb, CircleDot][i];
          return (
            <a
              key={key}
              href={key === "all" ? "#/projects" : "#/projects?view=" + key}
              aria-current={view === key ? "page" : undefined}
              {...activation(() => {
                if (view !== key) {
                  more(20);
                  trackEvent(
                    key === "ideas"
                      ? "idea_projects_viewed"
                      : "project_discovery_opened",
                    { source: "directory" },
                  );
                }
              })}
            >
              <Icon />
              {name}
            </a>
          );
        })}
      </div>
      <div className="projectHint">
        {view === "ideas"
          ? "These projects explicitly invite original proposals. Read their guidance before starting work."
          : view === "few"
            ? "Scanned projects with 0–3 indexed issues. A small inventory doesn’t imply permission to propose work."
            : view === "skills" && personalized
              ? "Ranked by skills, activity and public contribution guidance."
              : view === "skills"
                ? "Browse active projects or choose skills for personalized matches."
                : "Explore projects even when they have no indexed issues."}
        {!personalized && <> No saved skills yet. </>}{" "}
        <button className="mint" onClick={edit}>
          {personalized ? "Edit skills" : "Choose skills"}
        </button>
      </div>
      <div className="projectBar">
        <SearchBox
          q={f.q}
          set={(v) => filter("q", v)}
          placeholder="Search projects"
        />
        <button
          className="choice filterToggle"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal /> Filters {filtered || ""}
        </button>
        <div className="selectorGrid" data-open={expanded}>
          {Object.entries(choices).map(([k, values]) => {
            const key = k as keyof typeof choices;
            return (
              values.length > 0 && (
                <Select
                  key={k}
                  name={key === "sort" ? "Sort projects" : defaults[key]}
                  options={key === "sort" ? values : [defaults[key], ...values]}
                  value={f[key]}
                  set={(v) => filter(key, v)}
                />
              )
            );
          })}
        </div>
      </div>
      {gems.length > 0 && (
        <section className="worth">
          <h2>
            <Compass /> Worth exploring
          </h2>
          <div>
            {gems.map((r) => (
              <button key={r.p.id} onClick={() => open(r, "worth_exploring")}>
                <span>{r.p.project}</span>
                <small>
                  {r.mode === "IDEAS_WELCOME"
                    ? "Ideas welcome"
                    : r.issues.length + " indexed"}{" "}
                  · {r.matched[0] || r.p.language || r.tags[0] || "Explore"}
                </small>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="row spread resultBar">
        <strong role="status">
          {results.length} {results.length === 1 ? "project" : "projects"}
        </strong>
        {f.q || filtered > 0 ? (
          <button className="mint" onClick={reset}>
            Clear filters
          </button>
        ) : (
          <a href="#/">
            Find issues <ArrowRight />
          </a>
        )}
      </div>
      {!!unlisted.length && view === "all" && (
        <details className="notice">
          <summary>
            {unlisted.length} unavailable directory{" "}
            {unlisted.length === 1 ? "entry" : "entries"}
          </summary>
          {unlisted.join(", ")}
        </details>
      )}
      <div className="projects">
        {results.slice(0, limit).map((r) => {
          const { p, mode, matched, issues, available, beginner, tags } = r;
          const rate = responseRate(p);
          const guide = guideFor(r);
          return (
            <article className="panel projectCard" key={p.id}>
              <div className="row spread wrap">
                <span className={"mode " + mode}>
                  {r.unavailable
                    ? "Scan unavailable"
                    : !p.active
                      ? p.inactiveReason || "Inactive"
                      : r.stale
                        ? "Guidance expired"
                        : labels[mode]}
                </span>
                {r.pushed > 0 && <small>Pushed {ago(p.pushed)}</small>}
              </div>
              <h2>{p.project}</h2>
              <a
                className="projectOwner"
                href={p.url}
                target="_blank"
                rel="noreferrer"
              >
                {p.full}
                <ArrowUpRight />
              </a>
              <p className="projectDescription">
                {p.description ||
                  "Read the repository overview to learn what this project builds."}
              </p>
              <div className="row wrap tags">
                {tags.slice(0, 4).map((t) => (
                  <span key={t}>{t}</span>
                ))}
                {tags.length > 4 && <small>+{tags.length - 4}</small>}
              </div>
              {(matched.length > 0 ||
                view === "skills" ||
                r.learning.length > 0) && (
                <div className="matchLine">
                  {matched.length > 0 ? (
                    <strong>
                      Matches {matched.slice(0, 3).join(", ")}
                      {matched.length > 3 ? " +" + (matched.length - 3) : ""}
                    </strong>
                  ) : (
                    r.reasons[0]
                  )}
                </div>
              )}
              {rate !== undefined && (
                <small>
                  Maintainer replies on {Math.round(rate * 100)}% of sampled
                  issues
                </small>
              )}
              <div className="inventory">
                {issues.length} indexed ·{" "}
                <span>{available.length} likely available</span> ·{" "}
                {beginner.length} beginner
              </div>
              <div className="projectActions">
                <button className="primary" onClick={() => open(r, from)}>
                  Explore project <ArrowRight />
                </button>
                {mode === "IDEAS_WELCOME" ? (
                  <button className="mint" onClick={() => open(r, from, true)}>
                    <Lightbulb />
                    Propose an idea
                  </button>
                ) : mode === "DISCUSS_FIRST" && r.destination ? (
                  <a
                    href={r.destination}
                    {...activation(() =>
                      trackEvent(
                        "idea_destination_clicked",
                        projectParams(r, from),
                      ),
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Start a discussion
                  </a>
                ) : issues.length > 0 && mode !== "DISCUSS_FIRST" ? (
                  <a href={"#/?repo=" + encodeURIComponent(p.full)}>
                    View issues
                  </a>
                ) : (
                  <a
                    href={guide || repositoryLink(p, p.url + "#readme")}
                    {...activation(() =>
                      trackEvent(
                        "contribution_guide_opened",
                        projectParams(r, from),
                      ),
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <BookOpen />
                    {guide ? "Contribution guide" : "Read README"}
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!results.length && (
        <div className="panel empty">
          <p>
            {view === "ideas"
              ? "No verified idea invitations match this selection."
              : view === "skills"
                ? "No suitable matches yet. Try adjusting your skills."
                : "No matching projects. Try clearing your search or filters."}
          </p>
          <a href="#/projects" onClick={reset}>
            Browse all projects
          </a>
        </div>
      )}
      {results.length > limit && (
        <button className="primary my-4" onClick={() => more(limit + 20)}>
          Show more
        </button>
      )}
      {detail && (
        <ProjectDetails
          key={detail.p.id}
          proposal={selected?.proposal}
          r={detail}
          close={() => select(undefined)}
        />
      )}
    </section>
  );
}
