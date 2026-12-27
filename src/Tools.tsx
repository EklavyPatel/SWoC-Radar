import { issueLink, trackEvent } from "./analytics";
import { flags } from "./features";
import { useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  BookmarkPlus,
  CalendarCheck,
  Check,
  Copy,
  GitCompareArrows,
  Link2,
  Search,
  Terminal,
  Trash2,
  X,
  ArrowUpRight,
} from "lucide-react";
import { Sheet } from "./controls";
import { Badge, IssueCard, type Row } from "./issue";
import { ago, type Data, type Local } from "./data";
import { blank } from "./Filters";
import {
  daily,
  decode,
  encode,
  matching,
  unassigned,
  type Result,
  type Filter,
} from "./discovery";
import { useNavigate } from "react-router-dom";

export function useInbox(rows: Result[], local: Local) {
  return useMemo(() => {
    const alerts = rows
      .filter(unassigned)
      .sort((a, b) => b.i.unassigned!.localeCompare(a.i.unassigned!));
    const unread = alerts.filter(
      (r) => !local.alertsRead || r.i.unassigned! > local.alertsRead,
    );
    const searches = local.searches.map((search) => {
      const f = decode(search.query);
      const matches = f ? matching(rows, f, local) : [];
      const seen = new Set(search.seen);
      return { f, matches, fresh: matches.filter((r) => !seen.has(r.i.id)) };
    });
    return {
      alerts,
      unread,
      searches,
      newCount: searches.reduce((n, s) => n + s.fresh.length, 0),
    };
  }, [rows, local.searches, local.alertsRead, local.bookmarks, local.profile]);
}
type Inbox = ReturnType<typeof useInbox>;
type Open = (name: string) => void;
export function ToolBar({
  inbox,
  show,
  count,
}: {
  inbox: Inbox;
  show: Open;
  count: number;
}) {
  return (
    <div className="tools" role="group" aria-label="Discovery tools">
      <button onClick={() => show("daily")}>
        <CalendarCheck />
        Daily picks
      </button>
      <button
        aria-label="Saved searches"
        title="Saved searches"
        onClick={() => show("searches")}
      >
        <BookmarkPlus />
        <span>Searches</span>
        {!!inbox.newCount && <b>{inbox.newCount}</b>}
      </button>
      <button
        aria-label="Unassignment alerts"
        title="Unassignment alerts"
        onClick={() => show("alerts")}
      >
        <Bell />
        <span>Alerts</span>
        {!!inbox.unread.length && <b>{inbox.unread.length}</b>}
      </button>
      <button
        aria-label="Compare issues"
        className={count ? "chosen" : ""}
        title="Compare issues"
        onClick={() => show("compare")}
      >
        <GitCompareArrows />
        <span>Compare</span>
        {!!count && <b>{count}</b>}
      </button>
      <button
        aria-label="Share search"
        title="Share search"
        onClick={() => show("share")}
      >
        <Link2 />
        <span>Share</span>
      </button>
      <button
        aria-label="Command palette"
        title="Command palette (Ctrl or ⌘ + K)"
        onClick={() => show("commands")}
      >
        <Terminal />
        <kbd>Ctrl K</kbd>
      </button>
    </div>
  );
}
function Comparison({
  items,
  remove,
}: {
  items: Row[];
  remove: (id: number) => void;
}) {
  const fields: [string, (r: Row) => ReactNode][] = [
    [
      "Issue",
      ({ i, p }) => (
        <>
          <button
            className="float-right"
            aria-label={"Remove " + i.title}
            onClick={() => remove(i.id)}
          >
            <X />
          </button>
          <small>
            {p.full} #{i.number}
          </small>
          <br />
          <a
            href={i.url}
            {...issueLink("comparison", i)}
            target="_blank"
            rel="noreferrer"
          >
            {i.title} <ArrowUpRight />
          </a>
        </>
      ),
    ],
    ["Match", (r) => <strong className="mint">{r.rank.total}/100</strong>],
    ["Status", (r) => <Badge i={r.i} />],
    ["Difficulty", ({ i }) => i.difficulty],
    ["Issue skills", ({ i }) => i.skills.join(", ") || "Unspecified"],
    [
      "Your matches",
      ({ rank }) =>
        [...rank.specific, ...rank.general.map((s) => s + " (project)")].join(
          ", ",
        ) || "None detected",
    ],
    [
      "SWoC",
      ({ i }) => (i.excluded ? "Excluded" : i.program.join(", ") || "No label"),
    ],
    [
      "Competition",
      ({ i }) =>
        i.competition === null ? "Unknown" : i.competition + " interested",
    ],
    ["Assignment", ({ i }) => i.assignees.join(", ") || "None at last scan"],
    [
      "Evidence",
      ({ i }) => (
        <>
          {i.complete ? "Checked " + ago(i.verified) : "Incomplete checks"}
          {i.evidence
            .filter((e) => i.complete || e.kind !== "clear")
            .map((e, k) => (
              <a
                key={k}
                className="source"
                href={e.url}
                target="_blank"
                rel="noreferrer"
              >
                {e.text} <ArrowUpRight />
              </a>
            ))}
        </>
      ),
    ],
  ];
  return (
    <div
      className="matrix"
      tabIndex={0}
      role="region"
      aria-label="Issue comparison"
    >
      <table>
        <tbody>
          {fields.map(([name, render]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {items.map((r) => (
                <td key={r.i.id}>{render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Share({ f }: { f: Filter }) {
  const [message, set] = useState("");
  const encoded = encode(f);
  const link =
    location.origin +
    location.pathname +
    "#/?" +
    new URLSearchParams({ filters: encoded });
  if (location.protocol === "file:" || !decode(encoded))
    return (
      <p>
        Use the hosted site with a search of 500 characters or fewer to share
        this view.
      </p>
    );
  return (
    <>
      <p>
        The link includes your search text, filters and sort order. Skill
        matching, scores and bookmarks use the recipient’s local profile.
      </p>
      <input
        aria-label="Search link"
        readOnly
        onFocus={(e) => e.target.select()}
        value={link}
      />
      <button
        className="primary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            set("Copied");
          } catch {
            set("Select the link above and copy it manually.");
          }
        }}
      >
        <Copy />
        Copy link
      </button>
      <p role="status">{message}</p>
    </>
  );
}
function Commands({ commands }: { commands: [string, () => void][] }) {
  const [term, set] = useState(""),
    [cursor, move] = useState(0);
  const choices = commands.filter(([n]) =>
    n.toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <>
      <input
        aria-label="Find command"
        data-initial-focus
        placeholder="Find a command…"
        value={term}
        onChange={(e) => {
          set(e.target.value);
          move(0);
        }}
        onKeyDown={(e) => {
          if (!choices.length) return;
          if (e.key === "Enter") {
            e.preventDefault();
            choices[cursor]?.[1]();
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const next =
              (cursor + (e.key === "ArrowDown" ? 1 : -1) + choices.length) %
              choices.length;
            move(next);
            document
              .getElementById("cmd-" + next)
              ?.scrollIntoView?.({ block: "nearest" });
          }
        }}
      />
      {choices.map(([name, run], k) => (
        <button
          id={"cmd-" + k}
          className={"cmd " + (cursor === k ? "chosen" : "")}
          key={name}
          onClick={run}
        >
          {name}
          {cursor === k && <kbd>Enter</kbd>}
        </button>
      ))}
      {!choices.length && <p>No matching commands</p>}
    </>
  );
}
type Props = {
  modal: string;
  show: Open;
  local: Local;
  update: (v: Partial<Local>) => void;
  rows: Result[];
  inbox: Inbox;
  compare: number[];
  toggleCompare: (id: number) => void;
  choose: (ids: number[]) => void;
  data?: Data;
  page: number;
  apply: (f: Filter) => void;
  f: Filter;
};
export function Tools({
  modal,
  show,
  local,
  update,
  rows,
  inbox,
  compare,
  toggleCompare,
  choose,
  data,
  page,
  apply,
  f,
}: Props) {
  const [name, setName] = useState(""),
    [limit, more] = useState(10);
  const navigate = useNavigate();
  const titles: Record<string, string> = {
    searches: "Saved searches",
    daily: "Daily picks",
    alerts: "Unassignment alerts",
    compare: "Compare issues",
    commands: "Command palette",
    share: "Share search",
    badLink: "Invalid search link",
  };
  if (!Object.hasOwn(titles, modal)) return null;
  const close = () => show("");
  function open(filter: Filter) {
    if (!page) apply(filter);
    else {
      close();
      navigate("/?" + new URLSearchParams({ filters: encode(filter) }));
    }
  }
  const commands: [string, () => void][] = [
    ...Object.entries(titles)
      .filter(([key]) => !["badLink", "commands", "share"].includes(key))
      .map(([key, title]): [string, () => void] => [title, () => show(key)]),
    ["Edit preferences", () => show("prefs")],
    [
      "Toggle theme",
      () => {
        update({ light: !local.light });
        close();
      },
    ],
    [
      "Show likely available",
      () => open({ ...blank, quick: 2, status: ["LIKELY_AVAILABLE"] }),
    ],
    ["Clear filters", () => open(blank)],
    ...["Discover", "Projects", "Saved", "Tracker", "About"].map(
      (n, k): [string, () => void] => [
        "Go to " + n,
        () => {
          close();
          if (k === 1 && page !== 1)
            trackEvent("project_discovery_opened", { source: "navigation" });
          navigate(k ? "/" + n.toLowerCase() : "/");
        },
      ],
    ),
  ];
  if (flags.enableFirstContributionMode)
    commands.push([
      local.draft ? "Resume first issue guide" : "Find my first issue",
      () => show("first"),
    ]);
  if (flags.enableProfilePersonalization)
    commands.push(["Personalize with GitHub", () => show("profile")]);
  if (!page) commands.unshift(["Share search", () => show("share")]);
  const cards = (items: Row[]) => (
    <>
      {items.slice(0, limit).map((r) => (
        <IssueCard
          origin={modal === "daily" ? "daily_picks" : "other"}
          key={r.i.id}
          {...r}
          local={local}
          update={update}
          compact
        />
      ))}
      {items.length > limit && (
        <button className="primary" onClick={() => more(limit + 10)}>
          Show more
        </button>
      )}
    </>
  );
  const searches = local.searches;
  const query = encode(f);
  const items = compare
    .map((id) => rows.find((r) => r.i.id === id))
    .filter((r): r is Result => !!r);
  const picks =
    modal === "daily" && data ? daily(rows, data.at, local.profile.avoid) : [];
  return (
    <Sheet close={close} title={titles[modal]}>
      <div className={"toolSheet " + modal}>
        {modal === "commands" && <Commands commands={commands} />}
        {modal === "badLink" && (
          <>
            <p>
              This link contains invalid filters. The default feed is shown
              instead.
            </p>
            <button
              onClick={() => {
                close();
                navigate("/", { replace: true });
              }}
            >
              Back to Discover
            </button>
          </>
        )}
        {modal === "share" && <Share f={f} />}
        {modal === "daily" && (
          <>
            <p>
              {data &&
                new Date(data.at).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                })}{" "}
              · Up to ten likely available issues, one per project. Skill
              matches come first, then activity today and match score.
            </p>
            <button className="choice mb-4" onClick={() => show("prefs")}>
              {local.profile.skills.length
                ? "Edit your stack"
                : "Choose your skills"}
            </button>
            {!picks.length && (
              <p>No likely available opportunities in this snapshot.</p>
            )}
            {cards(picks)}
          </>
        )}
        {modal === "alerts" && (
          <>
            <p>
              Assignment removals in the last seven days. These in-app alerts
              update when you load a fresh snapshot. Check the current status
              before starting.
            </p>
            {inbox.unread.length > 0 && data && (
              <button
                className="choice mb-3"
                onClick={() => update({ alertsRead: data.at })}
              >
                <Check />
                Mark all read
              </button>
            )}
            {!inbox.alerts.length && (
              <p>No recent assignment removals detected.</p>
            )}
            {cards(
              inbox.alerts.map((r) => ({
                ...r,
                change:
                  (!local.alertsRead || r.i.unassigned! > local.alertsRead
                    ? "Unread · "
                    : "") +
                  "Unassigned " +
                  ago(r.i.unassigned),
              })),
            )}
          </>
        )}
        {modal === "compare" && (
          <>
            <p>
              Select the comparison icon beside a bookmark on two or three issue
              cards. Confirm availability on GitHub.
            </p>
            {items.length > 0 && (
              <>
                <button className="choice mb-3" onClick={() => choose([])}>
                  Clear comparison
                </button>
                {items.length === 3 && (
                  <small className="swipe">
                    Swipe the table to see the third issue.
                  </small>
                )}
                <Comparison items={items} remove={toggleCompare} />
              </>
            )}
          </>
        )}
        {modal === "searches" && (
          <>
            <p>
              Save up to 12 searches on this browser. New matches stay
              highlighted until you mark them seen.
            </p>
            {!page && data && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim() || searches.length >= 12 || !decode(query))
                    return;
                  update({
                    searches: [
                      {
                        name: name.trim(),
                        query,
                        seen: matching(rows, f, local).map((r) => r.i.id),
                      },
                      ...searches,
                    ],
                  });
                  setName("");
                }}
              >
                <input
                  maxLength={64}
                  value={name}
                  placeholder="Name this search"
                  aria-label="Search name"
                  onChange={(e) => setName(e.target.value)}
                />
                <button
                  className="primary"
                  disabled={
                    !name.trim() || searches.length >= 12 || !decode(query)
                  }
                >
                  Save search
                </button>
              </form>
            )}
            {!decode(query) && (
              <p>Shorten the search to 500 characters or fewer.</p>
            )}
            {searches.map(({ name }, k) => {
              const { f: filter, matches, fresh } = inbox.searches[k];
              return (
                <section key={k}>
                  <div className="row spread">
                    <strong>{name}</strong>
                    <button
                      aria-label={"Delete " + name}
                      onClick={() =>
                        update({
                          searches: searches.filter((_, index) => index !== k),
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <p>
                    {matches.length} matches ·{" "}
                    <span className="mint">{fresh.length} new</span>
                  </p>
                  <div className="row wrap">
                    <button
                      className="choice"
                      disabled={!filter}
                      onClick={() => filter && open(filter)}
                    >
                      <Search />
                      Open search
                    </button>
                    {fresh.length > 0 && (
                      <button
                        onClick={() =>
                          update({
                            searches: searches.map((s, j) =>
                              k === j
                                ? { ...s, seen: matches.map((r) => r.i.id) }
                                : s,
                            ),
                          })
                        }
                      >
                        Mark seen
                      </button>
                    )}
                  </div>
                  {!!fresh.length && (
                    <details>
                      <summary>View new matches</summary>
                      {cards(fresh)}
                    </details>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>
    </Sheet>
  );
}
