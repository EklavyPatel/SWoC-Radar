import { expect, it, vi, afterEach } from "vitest";
import { claims, verify, check, classify } from "../../src/verify";
import { PublicClient } from "../../src/github";
import { fixture } from "../fixtures/demo";
import cases from "../fixtures/parity.json";
import { overlay } from "../../src/overlay";
const i = fixture().issues[0],
  repo = "data-garden/leaf",
  at = new Date().toISOString(),
  signal = new AbortController().signal;
const c = {
  id: 5,
  body: "I am working on this",
  author_association: "NONE",
  html_url: i.url + "#issuecomment-5",
  updated_at: at,
  created_at: at,
  user: { login: "writer", type: "User" },
};
const raw = {
  ...i,
  html_url: i.url,
  state: "open",
  updated_at: at,
  assignees: [],
  locked: false,
  labels: [],
  comments: 0,
};
const pr = "https://github.com/" + repo + "/pull/3";
const ref = {
  event: "cross-referenced",
  source: { issue: { html_url: pr, pull_request: {} } },
};
function mock(...items: unknown[]) {
  const f = vi.fn(async () => {
    const x = items.shift();
    return typeof x === "number"
      ? new Response(null, { status: x })
      : new Response(JSON.stringify(x));
  });
  vi.stubGlobal("fetch", f);
  return f;
}
afterEach(() => vi.unstubAllGlobals());
it("shares claims and priority with Python", () => {
  for (const [body, kind] of cases)
    expect(
      claims([{ ...c, body: body! }], "", Date.now())[0]?.kind ?? null,
    ).toBe(kind);
  expect(
    claims([c, { ...c, body: "Please unassign me" }], "", Date.now()),
  ).toEqual([]);
  expect(classify(["work", "assigned"], false)).toBe("ASSIGNED");
  expect(classify([], false)).toBe("UNKNOWN");
});
it("deduplicates and caches assignment checks separately", async () => {
  const f = mock({ ...raw, assignees: [c.user] }, []);
  const [v] = await Promise.all([
    check(i, repo, signal),
    check(i, repo, signal),
  ]);
  await check(i, repo, signal);
  expect(v.status).toBe("ASSIGNED");
  expect(f).toHaveBeenCalledTimes(2);
  expect(i.status).toBe("LIKELY_AVAILABLE");
  expect(overlay(i, { ...v, time: 0 }).status).toBe("UNKNOWN");
});
it("removes confirmed closures locally", async () => {
  mock({ ...raw, state: "closed" });
  const v = await verify(i, repo, signal, new PublicClient());
  expect(overlay(i, v).liveClosed).toBe(true);
});
it("handles incomplete evidence", async () => {
  for (const responses of [
    [raw, 403],
    [raw, 500],
    [{ ...raw, comments: 2 }, [c]],
    [raw, [ref], 404],
    [raw, [{ event: "cross-referenced", source: { issue: { html_url: pr } } }]],
  ]) {
    mock(...responses);
    expect((await verify(i, repo, signal, new PublicClient())).status).toBe(
      "UNKNOWN",
    );
  }
});
it("identifies work and unassignment", async () => {
  mock({ ...raw, comments: 1 }, [c], [{ event: "commented" }]);
  expect((await verify(i, repo, signal, new PublicClient())).status).toBe(
    "POSSIBLY_IN_PROGRESS",
  );
  mock(raw, [{ event: "unassigned", created_at: at, assignee: c.user }]);
  expect((await verify(i, repo, signal, new PublicClient())).status).toBe(
    "LIKELY_AVAILABLE",
  );
});
it.each([
  ["open", "Fixes #128", "LINKED_OPEN_PR"],
  ["open", "See issue", "POSSIBLY_IN_PROGRESS"],
  ["closed", "", "LIKELY_AVAILABLE"],
])("verifies %s pull %s", async (state, body, status) => {
  mock(raw, [ref], {
    state,
    body,
    merged: false,
    html_url: pr,
    base: { repo: { private: false } },
  });
  expect((await verify(i, repo, signal, new PublicClient())).status).toBe(
    status,
  );
});
import statusCases from "../fixtures/availability.json";
it("uses the collector status priority for conflicting and incomplete evidence", () => {
  for (const [kinds, complete, expected] of statusCases)
    expect(
      classify(kinds as Parameters<typeof classify>[0], Boolean(complete)),
    ).toBe(expected);
});
