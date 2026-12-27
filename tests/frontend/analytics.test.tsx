// @vitest-environment-options {"url":"https://eklavypatel.github.io/SWoC-Radar/"}
import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { fixture } from "../fixtures/demo";

const tag = vi.fn();
const calls = (event: string) =>
  tag.mock.calls.filter(([cmd, name]) => cmd === "event" && name === event);
const campaign = "?utm_source=discord&utm_medium=community&utm_campaign=swoc7";
let script: HTMLScriptElement | undefined;
async function setup(id = "G-0000000000", query = "", umami = "") {
  vi.resetModules();
  vi.stubEnv("PROD", true);
  vi.stubEnv("MODE", "production");
  vi.stubEnv("VITEST", undefined);
  vi.stubEnv("VITE_GA4_MEASUREMENT_ID", id);
  vi.stubEnv("VITE_UMAMI_WEBSITE_ID", umami);
  vi.stubGlobal("gtag", tag);
  history.replaceState(null, "", "/SWoC-Radar/" + query + "#/?filters=private");
  vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
    if (node instanceof HTMLScriptElement) script = node;
    return node;
  });
  return import("../../src/analytics");
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  tag.mockClear();
  script = undefined;
});

it.each(["", "bad-id"])("disables missing or invalid IDs (%s)", async (id) => {
  const a = await setup(id);
  a.setConsent("allow");
  a.initializeAnalytics();
  expect(a.analyticsEnabled()).toBe(false);
  expect(script).toBeUndefined();
});
it("ignores other Pages paths and demo builds", async () => {
  await setup();
  vi.resetModules();
  history.replaceState(null, "", "/preview/");
  expect((await import("../../src/analytics")).analyticsAvailable).toBe(false);
  history.replaceState(null, "", "/SWoC-Radar/");
  vi.stubEnv("MODE", "demo");
  vi.resetModules();
  expect((await import("../../src/analytics")).analyticsAvailable).toBe(false);
});
it("gates consent, drops delayed work and disables tracking on withdrawal", async () => {
  const a = await setup();
  const before = a.captureTracking();
  a.initializeAnalytics();
  a.trackPageView("/");
  expect(script).toBeUndefined();
  a.setConsent("allow");
  a.trackPageView("/");
  before("issue_saved");
  a.trackEvent("search_used");
  a.setConsent("decline");
  script!.dispatchEvent(new Event("load"));
  expect(tag).not.toHaveBeenCalled();
  a.setConsent("allow");
  a.trackPageView("/");
  a.trackEvent("issue_saved");
  document.cookie = "swocradar_ga=mock; Path=/SWoC-Radar/; Secure";
  a.setConsent("decline");
  a.trackEvent("issue_saved");
  a.trackPageView("/saved");
  expect(calls("issue_saved")).toHaveLength(1);
  expect(calls("search_used")).toHaveLength(0);
  expect(calls("page_view")).toHaveLength(1);
  expect(document.cookie).not.toContain("swocradar_ga=");
});
it("loads once in StrictMode and counts navigation back, not rerenders", async () => {
  const a = await setup(undefined, campaign + "&secret=private");
  const { AnalyticsChoice } = await import("../../src/AnalyticsChoice");
  const view = (path: string) => (
    <StrictMode>
      <AnalyticsChoice pathname={path} />
    </StrictMode>
  );
  const ui = render(view("/"));
  fireEvent.click(screen.getByText("Allow analytics"));
  a.initializeAnalytics();
  expect(script?.async).toBe(true);
  expect(document.head.appendChild).toHaveBeenCalledTimes(1);
  script!.dispatchEvent(new Event("load"));
  ui.rerender(view("/"));
  ui.rerender(view("/projects"));
  ui.rerender(view("/"));
  expect(tag.mock.calls.filter(([cmd]) => cmd === "config")).toHaveLength(1);
  expect(calls("page_view").map((x) => x[2].page_title)).toEqual([
    "Discover",
    "Projects",
    "Discover",
  ]);
  expect(calls("page_view")[0][2].page_location).toBe(
    "https://eklavypatel.github.io/SWoC-Radar/" + campaign,
  );
  expect(JSON.stringify(tag.mock.calls)).not.toContain("private");
});
it("counts one issue per activation and excludes private data and unrelated links", async () => {
  const a = await setup(undefined, "?utm_source=private&token=private");
  a.setConsent("allow");
  a.trackPageView("/private");
  script!.dispatchEvent(new Event("load"));
  const { IssueCard } = await import("../../src/issue");
  const { score } = await import("../../src/score");
  const { initial } = await import("../../src/data");
  const data = fixture();
  const issue = {
    ...data.issues[0],
    title: "private",
    url: "https://github.com/private/repo/issues/1",
  };
  const ui = render(
    <IssueCard
      i={issue}
      p={data.repos[0]}
      change=""
      origin="discover"
      rank={score(issue, data.repos[0], initial.profile)}
      local={initial}
      update={vi.fn()}
    />,
  );
  const link = ui.getByText("Open on GitHub");
  expect(link.getAttribute("href")).toBe(issue.url);
  fireEvent.click(link, { ctrlKey: true });
  expect(calls("github_issue_open")).toHaveLength(1);
  fireEvent(link, new MouseEvent("auxclick", { button: 1, bubbles: true }));
  fireEvent(link, new MouseEvent("auxclick", { button: 2, bubbles: true }));
  a.issueLink("drawer", issue.url.replace("issues", "pull"))?.onClick({
    button: 0,
  });
  expect(calls("github_issue_open")).toHaveLength(2);
  expect(calls("github_issue_open")[0][2]).toMatchObject({
    source: "discover",
    availability: "likely_available",
  });
  const params = { outcome: "success" as const, note: "private" };
  a.trackEvent("live_verification", params);
  expect(JSON.stringify(tag.mock.calls)).not.toMatch(
    /private|github\.com|issues\/1/,
  );
});
it("tracks only explicit shortlist completion, including zero results", async () => {
  const a = await setup();
  a.setConsent("allow");
  a.trackPageView("/");
  script!.dispatchEvent(new Event("load"));
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const { default: FirstIssue } = await import("../../src/FirstIssue");
  const { initial } = await import("../../src/data");
  const view = (step: number) => (
    <StrictMode>
      <FirstIssue
        rows={[]}
        local={{
          ...initial,
          draft: { step, profile: initial.profile, time: "Flexible" },
        }}
        update={vi.fn()}
        close={vi.fn()}
      />
    </StrictMode>
  );
  const ui = render(view(4));
  expect(calls("recommendations_generated")).toHaveLength(0);
  fireEvent.click(screen.getByText("Back"));
  fireEvent.click(screen.getByText("Find issues"));
  ui.rerender(view(4));
  expect(calls("recommendations_generated")).toHaveLength(1);
  expect(calls("recommendations_generated")[0][2]).toMatchObject({
    result_count: 0,
    has_results: "no",
  });
});

it("counts a single private draft action under StrictMode and respects withdrawal", async () => {
  const a = await setup();
  const { default: Details } = await import("../../src/ProjectDetails");
  const { recommendProject } = await import("../../src/projectDiscovery");
  const { initial } = await import("../../src/data");
  const { demoFixture } = await import("../fixtures/demo");
  const p = demoFixture().repos[4];
  const r = recommendProject(p, initial.profile, [], Date.now(), "today");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  const view = () => (
    <StrictMode>
      <Details r={r} close={() => {}} />
    </StrictMode>
  );
  a.trackEvent("idea_proposal_started", { source: "drawer" });
  a.setConsent("allow");
  a.trackPageView("/projects");
  script!.dispatchEvent(new Event("load"));
  const ui = render(view());
  fireEvent.click(screen.getByText("Prepare my idea"));
  fireEvent.change(screen.getByLabelText("Proposed idea"), {
    target: { value: "private draft" },
  });
  ui.rerender(view());
  expect(calls("idea_proposal_started")).toHaveLength(1);
  const extra = {
    source: "drawer" as const,
    title: "private draft",
    full: p.full,
  };
  a.trackEvent("project_details_opened", extra);
  a.setConsent("decline");
  a.trackEvent("project_details_opened", extra);
  expect(calls("project_details_opened")).toHaveLength(1);
  expect(JSON.stringify(tag.mock.calls)).not.toContain("private draft");
  expect(JSON.stringify(tag.mock.calls)).not.toContain(p.full);
});

const website = "12345678-1234-4567-8123-123456789abc";
it("counts only canonical pages before opt-in and respects withdrawal", async () => {
  const post = vi.fn().mockResolvedValue({});
  vi.stubGlobal("fetch", post);
  const a = await setup(undefined, "?token=private", website);
  a.trackPageView("/");
  a.trackPageView("/");
  expect(script).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(
    "https://gateway.umami.is/api/send",
    expect.objectContaining({
      method: "POST",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    }),
  );
  expect(JSON.parse(post.mock.calls[0][1].body)).toEqual({
    type: "event",
    payload: {
      website,
      hostname: "eklavypatel.github.io",
      url: "/SWoC-Radar/",
      title: "Discover",
    },
  });
  a.setConsent("allow");
  a.trackPageView("/");
  a.trackPageView("/projects");
  expect(script).toBeDefined();
  a.setConsent("decline");
  a.trackPageView("/saved");
  expect(post).toHaveBeenCalledTimes(2);
});
it.each([{ doNotTrack: "1" }, { globalPrivacyControl: true }])(
  "respects %o",
  async (signal) => {
    vi.stubGlobal("navigator", signal);
    const post = vi.fn();
    vi.stubGlobal("fetch", post);
    const a = await setup("", "", website);
    expect(a.umamiAvailable).toBe(true);
    a.trackPageView("/");
    expect(post).not.toHaveBeenCalled();
  },
);
it("honors a stored decline and runs independently of Google", async () => {
  localStorage.setItem("swoc-radar-analytics-consent", "decline");
  const post = vi.fn().mockRejectedValue(new Error("blocked"));
  vi.stubGlobal("fetch", post);
  const a = await setup("", "", website);
  a.trackPageView("/");
  expect(post).not.toHaveBeenCalled();
  a.setConsent("allow");
  a.trackPageView("/");
  expect(post).toHaveBeenCalledTimes(1);
  expect(script).toBeUndefined();
});
