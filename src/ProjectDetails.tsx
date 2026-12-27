import { useState } from "react";
import { ArrowUpRight, BookOpen, Copy, Lightbulb } from "lucide-react";
import { Sheet } from "./controls";
import { Responses } from "./Responses";
import {
  activation,
  captureTracking,
  issueLink,
  trackEvent,
} from "./analytics";
import { ago } from "./data";
import { labels, repositoryLink } from "./contribution";
import type { Candidate } from "./projectDiscovery";

export function projectParams(
  r: Candidate,
  source:
    | "directory"
    | "recommendations"
    | "worth_exploring"
    | "drawer"
    | "ideas" = "drawer",
) {
  return {
    source,
    contribution_mode: r.mode,
    match_bucket:
      r.matched.length > 1 ? "multiple" : r.matched.length ? "one" : "none",
    has_available_issues: r.available.length ? "yes" : "no",
  } as const;
}
export function guideFor(r: Candidate) {
  return (
    repositoryLink(r.p, r.p.guide) ||
    (r.evidence?.excerpt ? repositoryLink(r.p, r.evidence.url) : undefined)
  );
}
const fields = [
  "Proposed idea",
  "Problem being solved",
  "Proposed solution",
  "Expected benefit",
  "Implementation approach",
  "Willingness to work on it",
];
export function markdown(values: string[]) {
  return fields
    .flatMap((label, i) =>
      values[i]?.trim() ? ["## " + label + "\n\n" + values[i].trim()] : [],
    )
    .join("\n\n");
}
function Proposal({ r }: { r: Candidate }) {
  const [values, set] = useState(fields.map(() => ""));
  const [message, notify] = useState("");
  const text = markdown(values);
  return (
    <section className="proposal">
      <p>
        Draft locally. Check for duplicates and follow the project’s template.
        Nothing is submitted or saved here.
      </p>
      {fields.map((field, i) => (
        <label key={field}>
          {field}
          <textarea
            rows={i === 0 ? 1 : 2}
            value={values[i]}
            onChange={(e) => {
              const next = values.slice();
              next[i] = e.target.value;
              set(next);
              notify("");
            }}
          />
        </label>
      ))}
      <h3>Markdown preview</h3>
      <pre>{text || "Enter your idea to preview the proposal."}</pre>
      <button
        className="choice"
        disabled={!text}
        onClick={async () => {
          const track = captureTracking();
          try {
            await navigator.clipboard.writeText(text);
            notify("Copied Markdown.");
            track("idea_proposal_copied", projectParams(r));
          } catch {
            notify(
              "Clipboard unavailable. Select the preview and copy it manually.",
            );
          }
        }}
      >
        <Copy />
        Copy Markdown
      </button>{" "}
      <span role="status">{message}</span>
    </section>
  );
}
export default function ProjectDetails({
  r,
  close,
  proposal,
}: {
  r: Candidate;
  close: () => void;
  proposal?: boolean;
}) {
  const { p, evidence, mode, issues, available, beginner, destination } = r;
  const [draft, prepare] = useState(false);
  const ideas = mode === "IDEAS_WELCOME";
  const guide = guideFor(r);
  const params = projectParams(r);
  const external = { target: "_blank", rel: "noreferrer" };
  const guideClick = activation(() =>
    trackEvent("contribution_guide_opened", params),
  );
  return (
    <Sheet title="Explore project" close={close}>
      <div className="projectDetails">
        <h2>{p.project}</h2>
        <a {...external} href={p.url}>
          {p.full}
          <ArrowUpRight />
        </a>
        <p>{p.description}</p>
        <div className="row tags wrap">
          {r.tags.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <p>{r.reasons.join(" ")}</p>
        <div className="row wrap">
          <a {...external} href={p.url + "#readme"} {...guideClick}>
            <BookOpen />
            README
          </a>
          {p.official && (
            <a {...external} href={p.official}>
              SWoC directory
            </a>
          )}
        </div>
        <section className="guidance">
          <h3>{labels[mode]}</h3>
          {r.stale && (
            <p>
              Earlier evidence expired. Confirm the current rules before
              proceeding.
            </p>
          )}
          {r.unavailable && (
            <p>The last scan failed. Check the repository directly.</p>
          )}
          {mode === "UNKNOWN" && (
            <p>
              {evidence?.conflict
                ? "Public instructions conflict."
                : "We could not confirm the project’s contribution preference."}{" "}
              Read the current guidelines or ask a maintainer.
            </p>
          )}
          {mode === "DISCUSS_FIRST" && (
            <p>
              Discuss your change with the maintainers before filing an issue or
              starting work.
            </p>
          )}
          {mode === "EXISTING_ISSUES_ONLY" && (
            <p>Choose an existing issue and follow the assignment process.</p>
          )}
          {evidence && (
            <>
              {mode !== "UNKNOWN" && evidence.instructions && (
                <p>{evidence.instructions}</p>
              )}
              {[evidence, evidence.conflict].map(
                (e, i) =>
                  e && (
                    <div key={i}>
                      {e.excerpt && <blockquote>{e.excerpt}</blockquote>}
                      <a href={e.url} {...external} {...guideClick}>
                        {e.source}
                        <ArrowUpRight />
                      </a>
                    </div>
                  ),
              )}
              <small>
                {evidence.confidence === "reviewed"
                  ? "Reviewed"
                  : "Automated check"}{" "}
                · {evidence.checked.slice(0, 10)} · Rule {evidence.rule}
              </small>
            </>
          )}
        </section>
        {ideas && (
          <>
            <h3>
              <Lightbulb />
              How to contribute your own idea
            </h3>
            <ol>
              <li>Explore the project and understand its purpose.</li>
              <li>Search for similar issues or discussions.</li>
              <li>Read the contribution guidelines.</li>
              <li>Submit or discuss your proposal in the requested format.</li>
              <li>Wait for maintainer approval before implementation.</li>
            </ol>
            <p>Acceptance, assignment and SWoC points are not guaranteed.</p>
            {!draft ? (
              <button
                className="choice"
                data-initial-focus={proposal || undefined}
                onClick={() => {
                  prepare(true);
                  trackEvent("idea_proposal_started", params);
                }}
              >
                Prepare my idea
              </button>
            ) : (
              <Proposal r={r} />
            )}
          </>
        )}
        <div className="row wrap">
          <a {...external} href={guide || p.url + "#readme"} {...guideClick}>
            {guide ? "Contribution guide" : "Read project guidelines"}
            <ArrowUpRight />
          </a>
          {destination && (
            <a
              className="primary"
              {...external}
              href={destination}
              {...activation(() =>
                trackEvent("idea_destination_clicked", params),
              )}
            >
              {ideas ? "Propose an idea" : "Start a discussion"}
              <ArrowUpRight />
            </a>
          )}
        </div>
        <h3>Issue overview</h3>
        <p>
          {issues.length} indexed · {available.length} likely available ·{" "}
          {beginner.length} beginner ·{" "}
          {issues.filter((i) => !i.complete).length} unchecked
        </p>
        <small>
          {p.active
            ? "Last scan " + ago(p.scanned)
            : p.inactiveReason || "Inactive"}{" "}
          · {p.source}
          {p.pushed ? " · Last push " + ago(p.pushed) : ""}
        </small>
        {beginner.length > 0 && (
          <>
            <h4>Beginner issues</h4>
            {beginner
              .slice()
              .sort(
                (a, b) =>
                  Number(b.status === "LIKELY_AVAILABLE") -
                  Number(a.status === "LIKELY_AVAILABLE"),
              )
              .slice(0, 3)
              .map((i) => (
                <a
                  key={i.id}
                  href={i.url}
                  {...external}
                  {...issueLink("drawer", i)}
                >
                  #{i.number} {i.title}
                  <ArrowUpRight />
                </a>
              ))}
          </>
        )}
        {issues.length > 0 ? (
          <a href={"#/?repo=" + encodeURIComponent(p.full)} onClick={close}>
            Explore existing issues
          </a>
        ) : (
          <p>No indexed issues. Explore the README for ways to contribute.</p>
        )}
        <Responses project={p} />
        <a
          {...external}
          href="https://github.com/EklavyPatel/SWoC-Radar/issues/new?template=project-information.yml"
          {...activation(() =>
            trackEvent("project_information_update_clicked", params),
          )}
        >
          Update project information
          <ArrowUpRight />
        </a>
        <small>
          SWoC Radar is independent. Corrections are reviewed before
          publication.
        </small>
      </div>
    </Sheet>
  );
}
