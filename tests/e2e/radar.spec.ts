import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const smoke = !!process.env.SMOKE;
const folder = resolve(smoke ? "dist" : "dist-demo");
const prefix = smoke ? process.env.PAGES_BASE || "/" : "/swoc-radar/";
const errors: string[] = [];
test.beforeEach(async ({ page, context }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // Chromium reports a network console event for the intentional 429 fixture.
    if (
      m.location().url === "https://api.github.com/users/limited" &&
      m.text().includes("429")
    )
      return;
    if (m.type() === "error") errors.push(m.text());
  });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "https://github.com")
      return route.fulfill({ body: "Intercepted external link" });
    if (
      url.origin !== "https://radar.test" ||
      !url.pathname.startsWith(prefix)
    ) {
      errors.push(url.href);
      return route.abort();
    }
    const file = resolve(
      folder,
      url.pathname.slice(prefix.length) || "index.html",
    );
    if (!file.startsWith(folder + "/")) throw Error("Unexpected path");
    await route.fulfill({ path: file });
  });
  await page.goto(prefix);
  await expect(page.getByText(/deeply checked/)).toBeVisible();
});
test.afterEach(() => expect(errors).toEqual([]));
test("production smoke", async ({ page }) => {
  test.skip(!smoke);
  await expect(page.getByText(/Demonstration fixtures/)).toHaveCount(0);
  const manifest = JSON.parse(
    readFileSync(folder + "/data/manifest.json", "utf8"),
  );
  const snapshot = JSON.parse(
    readFileSync(folder + "/data/snapshots/" + manifest.id + ".json", "utf8"),
  );
  expect(snapshot.repos.length).toBeGreaterThan(0);
  expect(
    snapshot.repos.every((p: { source: string }) =>
      ["manual", "directory"].includes(p.source),
    ),
  ).toBeTruthy();
  await page.goto(prefix + "#/projects");
  await expect(page.locator(".projects .panel").first()).toBeVisible();
});
test.describe("demo", () => {
  test.skip(smoke);
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    test("journey " + width, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 });
      const fit = async () =>
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      await fit();
      const star = page.getByRole("link", {
        name: "Star SWoC Radar on GitHub",
      });
      await expect(star).toBeVisible();
      await expect(star).toHaveAttribute(
        "href",
        "https://github.com/EklavyPatel/SWoC-Radar",
      );
      await expect(star).toHaveAttribute("target", "_blank");
      const click = async (name: string) =>
        page.getByRole("button", { name, exact: true }).first().click();
      await click("Preferences");
      for (const text of [
        "Python",
        "pandas",
        "Continue",
        "Beginner",
        "Continue",
        "Show recommendations",
        "Likely available",
        "View evidence",
      ])
        await click(text);
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByText("Availability evidence")).toBeVisible();
      await fit();
      await sheet.getByRole("button", { name: "Save issue" }).click();
      await sheet.getByRole("button", { name: "Add to tracker" }).click();
      await sheet.getByLabel("Private notes").fill("Review docs");
      await page.keyboard.press("Escape");
      await page.locator("nav").getByRole("link", { name: "Tracker" }).click();
      await page.reload();
      await expect(page.getByLabel("Private notes")).toHaveValue("Review docs");
      await page.getByRole("link", { name: "Saved" }).click();
      await expect(page.locator("article")).toHaveCount(1);
      const opened = context.waitForEvent("page");
      await page.getByRole("link", { name: "Open on GitHub" }).click();
      const tab = await opened;
      await expect(tab).toHaveURL(
        "https://github.com/data-garden/leaf/issues/128",
      );
      await fit();
    });
  }
});

test("radar, keyboard focus and low motion", async ({ page }) => {
  test.skip(smoke);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 960 });
  await expect(page.locator(".sweep")).toHaveCSS("animation-name", "none");
  await page.locator(".radarList button").first().click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.keyboard.press("j");
  await expect(page.locator("article .title").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox")).toBeFocused();
});

test("searches, alerts, daily picks and comparison on a phone", async ({
  page,
}) => {
  test.skip(smoke);
  await page.setViewportSize({ width: 375, height: 850 });
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const escape = () => page.keyboard.press("Escape");
  const sheet = page.getByRole("dialog");
  for (let k = 0; k < 3; k++) await click("Add to comparison");
  await expect(
    page.getByRole("button", { name: "Add to comparison" }).first(),
  ).toBeDisabled();
  await click("Compare issues");
  await expect(sheet.locator("tr").first().locator("td")).toHaveCount(3);
  await click("Clear comparison");
  await escape();
  await page.getByRole("searchbox").fill("python");
  await click("Saved searches");
  await page.getByLabel("Search name").fill("Data work");
  await click("Save search");
  await expect(sheet.getByText("Data work")).toBeVisible();
  await escape();
  await click("Unassignment alerts");
  await click("Mark all read");
  await escape();
  await page.reload();
  await click("Unassignment alerts");
  await expect(sheet.getByText("Mark all read")).toHaveCount(0);
  await escape();
  await click("Saved searches");
  await click("Open search");
  await expect(page.getByRole("searchbox")).toHaveValue("python");
  await click("Share search");
  const link = await page.getByLabel("Search link").inputValue();
  await escape();
  await page.goto(link);
  await page.reload();
  await expect(page.getByRole("searchbox")).toHaveValue("python");
  await page.keyboard.press("Control+k");
  await expect(page.getByLabel("Find command")).toBeFocused();
  await page.keyboard.type("daily");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Daily picks" }).locator("article"),
  ).toHaveCount(2);
  await expect(
    page.getByRole("dialog").getByText("Likely available", { exact: true }),
  ).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});

import { journeys } from "./v2";
for (const width of [390, 1440])
  test("V2 contributor workflows " + width, async ({ page }) => {
    test.skip(smoke);
    test.setTimeout(60000);
    await journeys(page, width);
  });

import { upgrade } from "./v21";
for (const [width, height] of [
  [320, 568],
  [360, 800],
  [375, 812],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1440, 900],
]) {
  test("V2.1 discovery " + width, async ({ page }) => {
    test.skip(smoke);
    test.setTimeout(60000);
    await upgrade(page, width, height);
  });
}

test("project guidance and private proposal", async ({ page }) => {
  test.skip(smoke);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Bring your own idea" }).click();
  const card = page.locator(".projectCard");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Seed library");
  await expect(card.getByText("View issues")).toHaveCount(0);
  const explore = card.getByRole("button", { name: "Explore project" });
  await explore.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Prepare my idea").click();
  await dialog.getByLabel("Proposed idea").fill("A seed calendar");
  await expect(dialog.locator("pre")).toHaveText(
    "## Proposed idea\n\nA seed calendar",
  );
  await page.keyboard.press("Escape");
  await expect(explore).toBeFocused();
  await page.getByRole("link", { name: "Few indexed issues" }).click();
  await expect(
    page.locator(".projectCard").filter({ hasText: "Workbench" }),
  ).toContainText("Guidelines not verified");
  await page.goBack();
  await expect(card).toHaveCount(1);
});
