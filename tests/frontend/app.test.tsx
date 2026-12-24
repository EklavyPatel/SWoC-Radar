import { beforeEach, afterEach, vi, it, expect } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  within,
} from "@testing-library/react";
import { HashRouter } from "react-router-dom";
import App from "../../src/App";
import { fixture } from "../fixtures/demo";
import {
  schema,
  changes,
  safe,
  initial,
  key,
  restore,
  load,
} from "../../src/data";
import { score } from "../../src/score";

const data = fixture();
const id = "a".repeat(32);
beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.scrollTo = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.endsWith("manifest.json") ? { version: 1, id } : { ...data, id },
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function app() {
  render(
    <HashRouter>
      <App />
    </HashRouter>,
  );
  await screen.findByText(data.issues[0].title);
}
it("guards bad stored profiles", () => {
  localStorage.setItem(key, "bad");
  expect(restore()).toEqual(initial);
});
it("ranks by specific evidence", () => {
  const profile = { ...initial.profile, skills: ["Python", "pandas"] };
  const [first, second] = data.issues;
  expect(score(first, data.repos[0], profile).parts[0]).toEqual(35);
  expect(score(second, data.repos[1], profile).parts[0]).toEqual(0);
  expect(score(first, data.repos[0], profile).total).toBeLessThanOrEqual(100);
});
it("does not invent availability or changes", () => {
  const i = data.issues[0];
  expect(changes(i, null)).toBe("");
  expect(changes(i, { at: data.at, ids: { [i.id]: "ASSIGNED" } })).toBe(
    "Availability changed",
  );
  expect(
    changes(
      { ...i, complete: false },
      { at: data.at, ids: { [i.id]: "ASSIGNED" } },
    ),
  ).toBe("");
  expect(safe({ ...i, verified: "2020-01-01T00:00:00Z" }, 24).status).toEqual(
    "UNKNOWN",
  );
  expect(safe({ ...i, complete: false }, 24).competition).toBeNull();
});
it("rejects mismatched snapshot and unsafe link", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ ...data, id: "bad" }),
    })),
  );
  await expect(load()).rejects.toThrow();
  expect(
    schema.safeParse({
      ...data,
      repos: [{ ...data.repos[0], url: "javascript:alert(1)" }],
    }).success,
  ).toBe(false);
});
it("handles offline and missing JSON", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(
    <HashRouter>
      <App />
    </HashRouter>,
  );
  expect(await screen.findByText(/Snapshot unavailable/)).toBeTruthy();
});
it("supports skip, filter, search and sorting", async () => {
  await app();
  fireEvent.click(screen.getByText("Preferences"));
  fireEvent.click(screen.getByText("Skip"));
  fireEvent.click(screen.getByLabelText("Beginner"));
  fireEvent.change(screen.getByLabelText("Sort"), {
    target: { value: "Newest first" },
  });
  fireEvent.change(screen.getByLabelText("Search"), {
    target: { value: "#128" },
  });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Search"), {
    target: { value: "never-found" },
  });
  expect(screen.getByText("No matching issues")).toBeTruthy();
});
it("explains a match and persists personal changes", async () => {
  await app();
  const card = within(screen.getAllByRole("article")[0]);
  fireEvent.click(card.getByText("Why this matches"));
  const sheet = within(screen.getByRole("dialog"));
  expect(sheet.getByText("Skill match")).toBeTruthy();
  fireEvent.click(sheet.getByLabelText("Save issue"));
  expect(restore().bookmarks["100"]).toBeTruthy();
  fireEvent.click(sheet.getByLabelText("Remove bookmark"));
  expect(restore().bookmarks["100"]).toBeUndefined();
  fireEvent.click(sheet.getByText("Add to tracker"));
  expect(restore().tracker["100"].stage).toBe("Interested");
  fireEvent.click(sheet.getByLabelText("Close"));
  fireEvent.click(screen.getByLabelText("Switch theme"));
  expect(restore().light).toBe(true);
});
it("validates and ranks 5000 issues without rendering every card", async () => {
  const big = fixture(5000);
  const start = performance.now();
  const parsed = schema.parse(big);
  const ranked = parsed.issues
    .map((i) => score(i, big.repos[i.repo], initial.profile).total)
    .sort((a, b) => b - a);
  console.log(
    "5000 issue validation and scoring (ms)",
    Math.round(performance.now() - start),
  );
  expect(ranked).toHaveLength(5000);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => ({ ...big, id }) })),
  );
  await app();
  expect(screen.getAllByRole("article")).toHaveLength(20);
}, 15000);

it("uses aliases and explicit skills without double counting repository matches", () => {
  const i = data.issues[0],
    project = data.repos[0];
  const result = score(i, project, { ...initial.profile, skills: ["Python"] });
  expect(result.parts[0]).toBe(20);
  expect(result.general).toEqual([]);
  const textOnly = {
    ...i,
    skills: [],
    labels: [],
    title: "Update latest rapid sync",
  };
  expect(
    score(textOnly, project, {
      ...initial.profile,
      interests: ["Testing", "Backend"],
    }).specific,
  ).toEqual([]);
});
it("supports search shortcuts, exact numbers and aliases", async () => {
  await app();
  const input = screen.getByLabelText("Search");
  fireEvent.keyDown(window, { key: "/" });
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "#12" } });
  expect(await screen.findByText("No matching issues")).toBeTruthy();
  fireEvent.change(input, { target: { value: "JS" } });
  expect(await screen.findByText(data.issues[2].title)).toBeTruthy();
  expect(screen.queryByText(data.issues[0].title)).toBeNull();
  input.blur();
  fireEvent.keyDown(window, { key: "j" });
  expect(document.activeElement?.classList.contains("title")).toBe(true);
});
it("selects an available project from the radar and removes the filter", async () => {
  await app();
  fireEvent.click(
    screen.getByRole("button", {
      name: /data-garden\/leaf · 2 likely available/,
    }),
  );
  expect(screen.getAllByRole("article")).toHaveLength(2);
  fireEvent.click(screen.getByLabelText("Remove filter data-garden/leaf"));
  expect(screen.getAllByRole("article")).toHaveLength(4);
});
it("preselects a suggested skill without writing until the wizard is finished", async () => {
  await app();
  fireEvent.click(screen.getByLabelText("Start with Python"));
  const sheet = within(screen.getByRole("dialog"));
  expect(
    sheet.getByRole("button", { name: "Python" }).getAttribute("aria-pressed"),
  ).toBe("true");
  expect(restore().profile.skills).toEqual([]);
  fireEvent.click(sheet.getByText("Python & data"));
  fireEvent.click(sheet.getByText("Continue"));
  fireEvent.click(sheet.getByText("Continue"));
  fireEvent.click(sheet.getByText("Show recommendations"));
  expect(restore().profile.skills).toEqual(["Python", "pandas", "NumPy"]);
});

it("shows newly matching results until acknowledged", async () => {
  localStorage.setItem(
    key,
    JSON.stringify({
      ...initial,
      searches: [{ name: "My search", query: '{"q":"#128"}', seen: [] }],
    }),
  );
  await app();
  fireEvent.click(screen.getByRole("button", { name: "Saved searches" }));
  const sheet = within(screen.getByRole("dialog"));
  expect(sheet.getByText("1 new")).toBeTruthy();
  fireEvent.click(sheet.getByText("Mark seen"));
  expect(sheet.getByText("0 new")).toBeTruthy();
  expect(restore().searches[0].seen).toEqual([100]);
  fireEvent.click(sheet.getByLabelText("Delete My search"));
  expect(restore().searches).toEqual([]);
});

import { flags } from "../../src/features";
it("supports the legacy workspace and preserves typing shortcuts", async () => {
  const enabled = { ...flags };
  try {
    for (const k of Object.keys(flags) as (keyof typeof flags)[])
      flags[k] = false;
    await app();
    expect(screen.queryByText("Personalize with GitHub")).toBeNull();
    expect(screen.queryByText("Find my first issue")).toBeNull();
    expect(screen.queryByText("Top picks for you")).toBeNull();
    const input = screen.getByRole("searchbox");
    fireEvent.keyDown(input, { key: "k", ctrlKey: true });
    expect(screen.queryByLabelText("Find command")).toBeNull();
    fireEvent.click(screen.getByText(data.issues[0].title));
    expect(screen.queryByText("Check availability now")).toBeNull();
    expect(screen.getByText("Availability evidence")).toBeTruthy();
  } finally {
    Object.assign(flags, enabled);
  }
});

it("opens GitHub personalization directly from Discover without sending a request", async () => {
  localStorage.setItem(key, JSON.stringify({ ...initial, done: true }));
  await app();
  const calls = vi.mocked(fetch).mock.calls.length;
  fireEvent.click(
    screen.getByRole("button", { name: "Personalize with GitHub" }),
  );
  expect(await screen.findByLabelText("GitHub username")).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(calls);
});
it("opens the first contribution guide directly without resetting skills", async () => {
  localStorage.setItem(
    key,
    JSON.stringify({
      ...initial,
      done: true,
      profile: { ...initial.profile, skills: ["Python"] },
    }),
  );
  await app();
  fireEvent.click(screen.getByRole("button", { name: "Find my first issue" }));
  const dialog = await screen.findByRole(
    "dialog",
    { name: "Find my first issue" },
    { timeout: 5000 },
  );
  expect(dialog.querySelector('button[aria-pressed="true"]')?.textContent).toBe(
    "Python",
  );
});
