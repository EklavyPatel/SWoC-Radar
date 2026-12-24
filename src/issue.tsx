import { Mark } from "./Radar";
import {
  Bookmark,
  GitCompareArrows,
  ArrowUpRight,
  MessageSquare,
  UserRound,
  Clock3,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  GitPullRequest,
  Hand,
  LockKeyhole,
  Hammer,
  Signal,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ago,
  label,
  stages,
  statuses,
  type Issue,
  type Project,
  type Local,
} from "./data";
import { Sheet, Select } from "./controls";
import { score, names, caps } from "./score";
import { useState, memo } from "react";

export const icons = [
  CheckCircle2,
  Hand,
  Hammer,
  UserRound,
  GitPullRequest,
  LockKeyhole,
  HelpCircle,
];
const checklist = [
  "Read the full GitHub issue",
  "Check the latest assignment status",
  "Review existing pull requests",
  "Read CONTRIBUTING.md",
  "Confirm SWoC eligibility",
  "Follow the maintainer’s assignment process",
  "Understand the task before requesting it",
];
export type Row = {
  i: Issue;
  p: Project;
  rank: ReturnType<typeof score>;
  change: string;
};
type Props = Row & {
  local: Local;
  update: (v: Partial<Local>) => void;
  compact?: boolean;
  comparing?: boolean;
  full?: boolean;
  toggleCompare?: (id: number) => void;
  tracking?: boolean;
};
export function Badge({ i }: { i: Issue }) {
  const index = statuses.indexOf(i.status),
    Icon = icons[index];
  return (
    <span className={"badge s" + index}>
      <Icon />
      {label(i.status)}
    </span>
  );
}
export const IssueCard = memo(function IssueCard({
  i,
  p,
  rank,
  change,
  local,
  update,
  compact,
  tracking,
  comparing,
  full,
  toggleCompare,
}: Props) {
  const [detail, open] = useState("");
  const saved = !!local.bookmarks[i.id],
    tracked = local.tracker[i.id],
    ref = { title: i.title, url: i.url };
  function bookmark() {
    const bookmarks = { ...local.bookmarks };
    if (saved) delete bookmarks[i.id];
    else bookmarks[i.id] = ref;
    update({ bookmarks });
  }
  function track(stage: string, note = "") {
    const tracker = { ...local.tracker };
    if (stage) tracker[i.id] = { ...ref, stage, note };
    else delete tracker[i.id];
    update({ tracker });
  }
  const save = (
    <button
      aria-label={saved ? "Remove bookmark" : "Save issue"}
      title={saved ? "Remove bookmark" : "Save issue"}
      className={saved ? "mint" : ""}
      onClick={bookmark}
    >
      <Bookmark fill={saved ? "currentColor" : "none"} />
    </button>
  );
  const github = (
    <a
      className="github"
      target="_blank"
      rel="noopener noreferrer"
      href={i.url}
    >
      Open on GitHub <ArrowUpRight />
    </a>
  );
  const tags = (
    <div className="row wrap tags">
      <Badge i={i} />
      <span className={"difficulty " + i.difficulty}>
        <Signal />
        {i.difficulty}
      </span>
      {i.skills.slice(0, 4).map((s) => (
        <span key={s}>{s}</span>
      ))}
      <span className={i.program.length ? "program" : ""}>
        {i.excluded ? "SWoC excluded" : i.program.join(", ") || "No SWoC label"}
      </span>
    </div>
  );
  const personal = tracked ? (
    <div className="tracking">
      <div className="row spread">
        <Select
          name="Personal stage"
          options={stages}
          value={tracked.stage}
          set={(s) => track(s, tracked.note)}
        />
        <button aria-label="Remove from tracker" onClick={() => track("")}>
          <Trash2 />
        </button>
      </div>
      <textarea
        placeholder="Private notes on this device"
        aria-label="Private notes"
        value={tracked.note}
        maxLength={800}
        onChange={(e) => track(tracked.stage, e.target.value)}
      />
    </div>
  ) : (
    <button className="primary" onClick={() => track(stages[0])}>
      <Plus />
      Add to tracker
    </button>
  );
  const evidence = (
    <section>
      <h3>
        <ShieldCheck />
        Availability evidence
      </h3>
      <p>
        {i.confidence} confidence ·{" "}
        {i.complete ? "Complete checks" : "Incomplete or expired checks"} ·{" "}
        {i.stale ? "Scan failed" : ago(i.verified)}
      </p>
      {!i.complete && (
        <p>
          Previous signals may be outdated. Missing checks cannot establish
          availability.
        </p>
      )}
      {i.evidence
        .filter((x) => i.complete || x.kind !== "clear")
        .map((x, k) => (
          <a
            className="source"
            href={x.url}
            target="_blank"
            rel="noreferrer"
            key={k}
          >
            {x.text} · {ago(x.at)} <ArrowUpRight />
          </a>
        ))}
      <p>
        {i.assignees.length
          ? "Assigned to " + i.assignees.join(", ")
          : "No assignees at last scan"}{" "}
        · {i.comments} comments
      </p>
      <p>Last inventory check {new Date(i.checked).toLocaleString()}</p>
    </section>
  );
  const why = (
    <section>
      <h3>
        <Sparkles />
        Heuristic match · {rank.total}/100
      </h3>
      <p>
        Issue matches {rank.specific.join(", ") || "none selected"} · Project
        matches {rank.general.join(", ") || "none selected"}
      </p>
      {rank.parts.map((v, k) => (
        <div className="breakdown" key={k}>
          {names[k]}
          <progress value={v} max={caps[k]} />
          <span>
            {v}/{caps[k]}
          </span>
        </div>
      ))}
      <p>
        {local.profile.experience} profile · {i.reason}
      </p>
      <a href="#/about" onClick={() => open("")}>
        How scores work
      </a>
    </section>
  );
  return (
    <article className={"issue " + (compact ? "compact" : "")}>
      <div className="row spread">
        <div className="row repo">
          <Mark name={p.full} />
          <a
            href={"#/?repo=" + encodeURIComponent(p.full)}
            title={"View all issues in " + p.full}
          >
            {p.full}
          </a>{" "}
          <code>#{i.number}</code>
        </div>
        <div className="row">
          <button
            aria-label={"Explain match score " + rank.total + " of 100"}
            className="score"
            onClick={() => open("why")}
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <circle
                cx="12"
                cy="12"
                r="9"
                pathLength="100"
                strokeDasharray={rank.total + " 100"}
              />
            </svg>
            {rank.total}
            <small>/100</small>
          </button>
          {toggleCompare && (
            <button
              className="vs"
              aria-pressed={!!comparing}
              disabled={full && !comparing}
              title={
                comparing
                  ? "Remove from comparison"
                  : full
                    ? "Compare up to three issues"
                    : "Add to comparison"
              }
              aria-label={
                comparing ? "Remove from comparison" : "Add to comparison"
              }
              onClick={() => toggleCompare(i.id)}
            >
              <GitCompareArrows />
            </button>
          )}
          {save}
        </div>
      </div>
      <button className="title" onClick={() => open("details")}>
        {i.title}
      </button>
      {!compact && (
        <p className="line-clamp-2">
          {i.description
            .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
            .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
            .replace(/(^|\s)[#>*_]+|\*\*/g, " ")
            .trim() || "No description provided."}
        </p>
      )}
      {tags}
      {saved && i.assignees.length > 0 && (
        <p className="s1">
          This saved issue has a GitHub assignee. Check before starting.
        </p>
      )}
      {change && <p className="mint">{change}</p>}
      <div className="row wrap meta">
        <span>
          <MessageSquare />
          {i.comments}
        </span>
        <span>
          <UserRound />
          {i.assignees.length ? i.assignees.length + " assigned" : "Unassigned"}
        </span>
        <span>
          <Clock3 />
          {i.stale
            ? "Stale inventory"
            : i.complete
              ? "Verified " + ago(i.verified)
              : "Incomplete checks"}
        </span>
      </div>
      <div className="actions row wrap">
        <button onClick={() => open("why")}>
          <Sparkles />
          Why this matches
        </button>
        <button onClick={() => open("evidence")}>
          <ShieldCheck />
          View evidence
        </button>
        {github}
      </div>
      {tracking && personal}
      {detail && (
        <Sheet title="Issue details" close={() => open("")}>
          <a href={p.url} target="_blank" rel="noreferrer">
            {p.full} · #{i.number}
          </a>
          <h2>{i.title}</h2>
          {tags}
          <p>
            Confirm availability and program rules on GitHub before starting.
          </p>
          <div className="row wrap">
            {github}
            {save}
            {!tracked && personal}
          </div>
          {detail === "why" ? why : evidence}
          <section>
            <h3>Issue summary</h3>
            <p>{i.description || "No description provided."}</p>
            <p>Issue skills · {i.skills.join(", ") || "Unspecified"}</p>
            <p>Project technologies · {p.skills.join(", ") || "Unspecified"}</p>
            <p>Labels · {i.labels.join(", ") || "None"}</p>
          </section>
          {detail === "why" ? evidence : why}
          {tracked && personal}
          <h3>Before you contribute</h3>
          {p.guide && (
            <a href={p.guide} target="_blank" rel="noreferrer">
              Read the contribution guide ↗
            </a>
          )}
          {checklist.map((x) => (
            <label key={x}>
              <input type="checkbox" />
              {x}
            </label>
          ))}
        </Sheet>
      )}
    </article>
  );
});
