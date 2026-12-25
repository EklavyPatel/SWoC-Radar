import { captureTracking, issueLink } from "./analytics";
import { LiveSync } from "./overlay";
import { useContext, useEffect, useRef, useState, lazy, Suspense } from "react";
import { RefreshCw } from "lucide-react";
import { ago, label, type Issue } from "./data";
import { cached, check, type Verification } from "./verify";
import { problem } from "./github";
import { browserLimits, flags } from "./features";
const Markdown = lazy(() => import("./Markdown"));
export default function Live({
  i,
  repo,
  observed,
  requested,
}: {
  i: Issue;
  repo: string;
  requested?: boolean;
  observed: (v: Verification) => void;
}) {
  const sync = useContext(LiveSync),
    controller = useRef<AbortController | null>(null),
    pending = useRef<Verification | null>(null);
  const [result, set] = useState(() => cached(i.id)),
    [busy, start] = useState(false),
    [error, fail] = useState("");
  const [expired, expire] = useState(false);
  useEffect(() => {
    if (result) {
      const id = setTimeout(
        () => expire(true),
        Math.max(0, result.time + browserLimits.cacheMs - Date.now()),
      );
      return () => clearTimeout(id);
    }
  }, [result]);
  useEffect(
    () => () => {
      controller.current?.abort();
      if (pending.current) sync(i.id, pending.current);
    },
    [sync, i.id],
  );
  async function run() {
    if (busy) return;
    const c = new AbortController();
    controller.current = c;
    start(true);
    fail("");
    const track = captureTracking();
    const finished = (message?: string) =>
      track("live_verification", {
        outcome: !message
          ? "success"
          : /limit|budget/i.test(message)
            ? "rate_limited"
            : /not found|moved|unavailable/i.test(message)
              ? "unavailable"
              : "error",
      });
    try {
      const r = await check(i, repo, c.signal);
      if (!c.signal.aborted) {
        pending.current = r;
        observed(r);
        set(r);
        expire(false);
        finished(r.error);
      }
    } catch (e) {
      if (!c.signal.aborted) {
        fail(problem(e));
        finished(problem(e));
      }
    } finally {
      start(false);
    }
  }
  useEffect(() => {
    if (!requested || result) return;
    const timer = setTimeout(() => void run(), 0);
    return () => clearTimeout(timer);
  }, [requested, result]);
  return (
    <section className="liveCheck">
      <button
        className="choice"
        disabled={busy || (!!result && !expired)}
        onClick={run}
      >
        <RefreshCw />
        {busy
          ? "Checking GitHub…"
          : result && !expired
            ? "Checked · retry after 5 min"
            : "Check availability now"}
      </button>
      {busy && (
        <button onClick={() => controller.current?.abort()}>Cancel</button>
      )}
      <div role="status">
        {error && (
          <p>
            {error} Previous evidence retained.{" "}
            <a
              href={i.url}
              {...issueLink("drawer", i)}
              target="_blank"
              rel="noreferrer"
            >
              Open GitHub
            </a>
          </p>
        )}
        {result && (
          <>
            <p>
              Snapshot · {label(i.snapshotStatus ?? i.status)} ·{" "}
              {ago(i.snapshotVerified ?? i.verified)}
            </p>
            <strong>
              {expired ? "Expired check" : "Live verification"} ·{" "}
              {label(result.status)} · {new Date(result.at).toLocaleString()}
            </strong>
            {result.status === "CLOSED" && (
              <p>This issue is closed. Saved notes and bookmarks are kept.</p>
            )}
            {result.assignees.length > 0 && (
              <p>Assigned to {result.assignees.join(", ")}</p>
            )}
            <p>Checked · {result.checks.join(" · ")}</p>
            {!result.complete && (
              <p>
                {result.status === "UNKNOWN"
                  ? "Currently unassigned. Discussion and PR checks incomplete. "
                  : ""}
                Skipped or incomplete ·{" "}
                {["Discussion", "Timeline", "PR references"]
                  .filter((x) => !result.checks.includes(x))
                  .join(", ")}
                . {result.error}
              </p>
            )}
            {result.signals.map((e, k) => (
              <a
                className="source"
                key={k}
                href={e.url}
                target="_blank"
                rel="noreferrer"
              >
                {e.text} ↗
              </a>
            ))}
          </>
        )}
      </div>
      {result && flags.enableImprovedMarkdown && (
        <details>
          <summary>Current description from GitHub</summary>
          <Suspense fallback="Loading…">
            <Markdown body={result.body} />
          </Suspense>
        </details>
      )}
    </section>
  );
}
