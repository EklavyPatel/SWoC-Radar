import type { Project } from "./data";
import { flags } from "./features";
export function Responses({ project }: { project: Project }) {
  if (!flags.enableMaintainerInsights) return null;
  const r = project.response;
  return (
    <details className="responses">
      <summary>
        Project responses ·{" "}
        {!r || r.rate === undefined || r.sampled < r.minimum
          ? "Insufficient data"
          : r.responded + " of " + r.sampled + " sampled issues"}
      </summary>
      {r && (
        <p>
          {r.start} to {r.end} · {r.sampled} complete observations of{" "}
          {r.eligible} eligible open issues.{" "}
          {r.rate !== undefined && (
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
