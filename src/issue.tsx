import { issueLink, trackEvent, type IssueSource } from "./analytics";
import { program, programBadge } from "./program";
import { personalized, scopeOf } from "./fit";
import { overlay } from "./overlay";
import type { Verification } from "./verify";
import { Responses, responseRate } from "./Responses";
import { competition } from "./competition";

import { Mark } from "./Radar";
import {
  RefreshCw,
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
import { currentModel, rankIssue, score, scale, unavailable } from "./score";
import { flags } from "./features";
import { useState, memo, lazy, Suspense } from "react";

const Live = lazy(() => import("./live"));
const Markdown = lazy(() => import("./Markdown"));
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
  "Review the repository",
  "Check the latest assignment status",
  "Review existing pull requests",
  "Read CONTRIBUTING.md",
  "Confirm SWoC eligibility",
  "Follow the maintainer’s assignment process",
  "Understand the expected changes before requesting it",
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
  origin?: IssueSource;
};
export function Badge({ i }: { i: Issue }) {
  if (i.liveClosed) return <span className="badge">Closed · GitHub</span>;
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
  i: source,
  p,
  rank: originalRank,
  change,
  local,
  update,
  compact,
  tracking,
  origin = "other",
  comparing,
  full,
  toggleCompare,
}: Props) {
  const [detail, open] = useState("");
  const [observation, observed] = useState<Verification>();
  const i = detail && observation ? overlay(source, observation) : source;
  const rank = i === source ? originalRank : rankIssue(i, p, local.profile);
  const saved = !!local.bookmarks[i.id],
    tracked = local.tracker[i.id],
    ref = { title: i.title, url: i.url };
  function bookmark() {
    const bookmarks = { ...local.bookmarks };
    if (saved) delete bookmarks[i.id];
    else bookmarks[i.id] = ref;
    update({ bookmarks });
    if (!saved) trackEvent("issue_saved");
  }
  function track(stage: string, note = "") {
    const tracker = { ...local.tracker };
    if (stage) tracker[i.id] = { ...ref, stage, note };
    else delete tracker[i.id];
    update({ tracker });
    if (stage && !tracked) trackEvent("tracker_added");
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
  const github = (from: IssueSource) => (
    <a
      className="github"
      target="_blank"
      rel="noopener noreferrer"
      href={i.url}
      {...issueLink(from, i)}
    >
      Open on GitHub <ArrowUpRight />
    </a>
  );
  const crowd = competition(i);
  const tags = (expanded: boolean) => (
    <div className="row wrap tags">
      <Badge i={i} />
      <span className={"difficulty " + i.difficulty}>
        <Signal />
        {i.difficulty}
      </span>
      {flags.enableCompetitionIntelligence && expanded && (
        <span title="Recent interest, work claims and public PRs">
          Competition · {crowd.grade}
        </span>
      )}
      {i.skills.slice(0, 3).map((s) => (
        <span key={s}>{s}</span>
      ))}
      <span className={program(i).supported ? "program" : ""}>
        {flags.enableEligibility || i.excluded
          ? programBadge(i)
          : i.program.join(", ") || "No SWoC label"}
      </span>
    </div>
  );
  const personal = tracked ? (
    <div className="tracking">
      {flags.enableWorkspaceV2 && (
        <div className="stageProgress">
          <strong>My progress · {tracked.stage}</strong>
          {stages.slice(0, -1).includes(tracked.stage) && (
            <progress
              aria-label="Personal contribution stage"
              max={6}
              value={stages.indexOf(tracked.stage) + 1}
            />
          )}
        </div>
      )}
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
        {personalized(local.profile)
          ? "Heuristic match"
          : "Opportunity score"}{" "}
        · {rank.total}/100
      </h3>
      <p>
        Issue matches {rank.specific.join(", ") || "none selected"} · Project
        matches {rank.general.join(", ") || "none selected"}
      </p>
      {flags.enableRecommendationV2 && (
        <p>
          {unavailable(i) ? (
            "Unavailable for recommendations. Match points are disabled."
          ) : (
            <>
              Evidence confidence · {i.confidence}.{" "}
              {(!flags.enableMaintainerInsights ||
                responseRate(p) === undefined) &&
                "No project sample used · neutral response score."}{" "}
              {i.skills.some((t) => local.profile.learning?.includes(t)) &&
                "Includes a learning interest."}{" "}
              Skill evidence comes from issue labels and text before the wider
              stack.
            </>
          )}
        </p>
      )}
      {currentModel() && (
        <p>
          Estimated suitability · {scopeOf(i).scope} ({scopeOf(i).confidence}{" "}
          confidence) · {scopeOf(i).reason}.{" "}
          {scopeOf(i).estimate ?? "Time estimate unavailable."}{" "}
          {rank.parts.reduce((a, b) => a + b, 0) > rank.total && (
            <>
              Score capped at {rank.total} due to{" "}
              {!i.complete
                ? "incomplete checks"
                : scopeOf(i).scope === "Advanced scope"
                  ? "advanced scope"
                  : "limited or conflicting technical fit"}
              .
            </>
          )}
        </p>
      )}
      {rank.parts.map((v, k) => (
        <div className="breakdown" key={k}>
          {scale().names[k]}
          <progress value={v} max={scale().caps[k]} />
          <span>
            {v}/{scale().caps[k]}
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
          {(i.preview ??
            (i.truncated === undefined &&
            /\s[.,;]|\bto with\b/.test(i.description)
              ? "Earlier excerpt may omit code. Open the original issue on GitHub."
              : i.description
                  .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
                  .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
                  .replace(/(^|\s)[#>]+(?=\s)|\*\*|`/g, "")
                  .trim())) ||
            "No description provided."}
        </p>
      )}
      {tags(false)}
      {saved && i.assignees.length > 0 && (
        <p className="s1">
          This saved issue has a GitHub assignee. Check before starting.
        </p>
      )}
      {change && <p className="mint">{change}</p>}
      <div className="row wrap meta">
        {rank.specific.length > 0 && (
          <span className="mint">
            Matches {rank.specific.slice(0, 2).join(", ")}
          </span>
        )}
        {flags.enableLiveVerification && (
          <button
            className="quickVerify"
            aria-label={"Check availability now for #" + i.number}
            title="Check availability now"
            onClick={() => open("verify")}
          >
            <RefreshCw /> Check now
          </button>
        )}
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
        {github(origin)}
      </div>
      {tracking && personal}
      {detail && (
        <Sheet title="Issue details" close={() => open("")}>
          <a href={p.url} target="_blank" rel="noreferrer">
            {p.full} · #{i.number}
          </a>
          <h2>{i.title}</h2>
          {tags(true)}
          <p>
            Participation rules vary by project. Confirm eligibility with the
            maintainer before contributing.{" "}
            {i.instruction && (
              <a
                href={i.instruction}
                {...issueLink("drawer", i.instruction)}
                target="_blank"
                rel="noreferrer"
              >
                Project instructions
              </a>
            )}{" "}
            {i.program.length > 0 && "Program labels · " + i.program.join(", ")}
          </p>
          <div className="row wrap">
            {github("drawer")}
            {save}
            {!tracked && personal}
          </div>
          {flags.enableLiveVerification && (
            <Suspense fallback="Preparing verification…">
              <Live
                requested={detail === "verify"}
                i={source}
                repo={p.full}
                observed={observed}
              />
            </Suspense>
          )}
          {detail === "why" ? why : evidence}
          <section>
            <h3>Issue summary</h3>
            {flags.enableImprovedMarkdown ? (
              <Suspense fallback={<p>Loading description…</p>}>
                {i.truncated === undefined && (
                  <p>
                    Legacy excerpt may omit code. Read the original on GitHub.
                  </p>
                )}
                <Markdown body={i.description} />
                {i.truncated !== false && (
                  <a
                    href={i.url}
                    {...issueLink("drawer", i)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Snapshot excerpt · Read full issue on GitHub ↗
                  </a>
                )}
              </Suspense>
            ) : (
              <p>{i.description || "No description provided."}</p>
            )}
            <p>Issue skills · {i.skills.join(", ") || "Unspecified"}</p>
            <p>Project technologies · {p.skills.join(", ") || "Unspecified"}</p>
            <p>Labels · {i.labels.join(", ") || "None"}</p>
          </section>
          {detail === "why" ? evidence : why}
          {flags.enableCompetitionIntelligence && (
            <section>
              <h3>Competition · {crowd.grade}</h3>
              {i.complete && i.competition !== null ? (
                <>
                  <p>
                    {i.competition} recent contributors · {crowd.work} active
                    work claims · {crowd.pulls} open PR references
                  </p>
                  <p>
                    Withdrawals · {i.withdrawn ?? "Not measured"} · Project-team
                    reply ·{" "}
                    {i.teamReply === undefined
                      ? "Not measured"
                      : i.teamReply
                        ? "Observed"
                        : "None observed"}
                  </p>
                  {crowd.recent && (
                    <p>Latest active signal · {ago(crowd.recent)}</p>
                  )}
                </>
              ) : (
                <p>Discussion or PR evidence is incomplete.</p>
              )}
              <p>
                Recent requests count once per person. Work claims and open PRs
                carry more weight. See the linked evidence above. Low interest
                does not guarantee assignment.
              </p>
            </section>
          )}
          <Responses project={p} />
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
