import { days, type Project } from "./data";
import { flags } from "./features";
export function expired(r: Project["response"]) {
  return !!r?.observedAt && days(r.observedAt) > 1;
}
export function responseRate(p: Project) {
  const r = p.response;
  return r && !expired(r) && r.sampled >= r.minimum ? r.rate : undefined;
}
export function Responses({ project }: { project: Project }) {
  if (!flags.enableMaintainerInsights) return null;
  const r = project.response;
  return (
    <details className="responses">
      <summary>
        Project responses ·{" "}
        {!r
          ? "Awaiting analysis"
          : expired(r)
            ? "Analysis expired"
            : r.sampled < r.minimum
              ? r.sampled + " complete samples · " + r.minimum + " required"
              : r.rate === undefined
                ? "Response data unavailable"
                : r.responded + " of " + r.sampled + " sampled issues"}
      </summary>
      {r && (
        <p>
          {r.start} to {r.end} · {r.sampled} complete observations of{" "}
          {r.eligible} eligible open issues.{" "}
          {!!r.incomplete && <>Incomplete checks · {r.incomplete}. </>}
          {!!r.missingAuthor && (
            <>Missing author metadata · {r.missingAuthor}. </>
          )}
          {!expired(r) && r.sampled >= r.minimum && r.rate !== undefined && (
            <>
              Observed replies · {Math.round(r.rate * 100)}%.{" "}
              {r.medianHours !== undefined && (
                <>
                  Median first reply among answered issues · {r.medianHours}{" "}
                  hours. Latest observed team comment · {r.latest?.slice(0, 10)}
                  .
                </>
              )}
            </>
          )}
        </p>
      )}
      <p>
        Owners, members and collaborators replying to another author. Excludes
        recognized bots and automated welcomes. At least {r?.minimum ?? 10}{" "}
        complete samples required. Open issues alone may skew results. No
        guaranteed response time.
      </p>
    </details>
  );
}
