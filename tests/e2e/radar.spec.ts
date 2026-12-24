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
