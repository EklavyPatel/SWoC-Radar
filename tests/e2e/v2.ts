import type { Page } from "@playwright/test";
export async function journeys(page: Page, width: number, capture = false) {
  const base = page.url().split("#")[0];
  await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
  page.setDefaultTimeout(6000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  const click = (name: string) => button(name).click();
  const esc = () => page.keyboard.press("Escape");
  const dialog = page.getByRole("dialog").last();
  const inside = (name: string) =>
    dialog.getByRole("button", { name, exact: true }).first().click();
  const nav = (name: string) =>
    page.locator("nav").getByRole("link", { name, exact: true }).click();
  function assert(value: unknown, reason: string) {
    if (!value) throw Error(reason);
  }
  async function shot(name: string) {
    await page.waitForTimeout(310);
    assert(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll("dialog")).every(
            (d) => d.scrollWidth <= d.clientWidth,
          ),
      ),
      name + " width",
    );
    if (capture)
      await page.screenshot({
        path: "submission/v2/screenshots/demo-" + width + "-" + name + ".png",
      });
  }
  const url = "https://github.com/data-garden/leaf/issues/128",
    ref = { url, title: "Handle missing values in CSV imports" };
  const legacy = {
    profile: {
      skills: [],
      interests: [],
      difficulty: "Any",
      experience: "Beginner",
      uncertain: true,
    },
    done: true,
    light: true,
    seen: null,
    bookmarks: { "100": ref },
    tracker: { "100": { ...ref, note: "Fixture note", stage: "Researching" } },
  };
  await page.evaluate(
    (v) => localStorage.setItem("radar-demo", JSON.stringify(v)),
    legacy,
  );
  await page.goto(
    base + "#/?filters=" + encodeURIComponent(JSON.stringify({ q: "#128" })),
  );
  await page.reload();
  await page.locator("article").first().waitFor();
  assert(await page.locator("html.light").count(), "theme");
  assert(
    (await page.getByRole("searchbox").inputValue()) === "#128",
    "V1 link",
  );
  await nav("Saved");
  await page.locator("article").first().waitFor();
  await nav("Tracker");
  assert(
    (await page.getByLabel("Private notes").inputValue()) === "Fixture note",
    "notes",
  );
  await page.goBack();
  await page.locator("article").first().waitFor();
  await page.goForward();
  await page.getByLabel("Private notes").waitFor();
  await nav("Discover");
  await click("Switch theme");
  await click("Compact list");
  await page.locator("article.compact").first().waitFor();
  await click("Cards");
  await page.keyboard.press("/");
  assert(
    await page.evaluate(
      () => document.activeElement?.getAttribute("aria-label") === "Search",
    ),
    "shortcut",
  );
  await page.getByRole("searchbox").blur();
  await page.route("https://api.github.com/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/users/limited")
      return route.fulfill({ status: 429, json: {} });
    if (path === "/users/tester")
      return route.fulfill({ json: { login: "tester", type: "User" } });
    if (path === "/users/tester/repos")
      return route.fulfill({
        json: [
          {
            name: "demo",
            private: false,
            owner: { login: "tester" },
            fork: false,
            archived: false,
            language: "Python",
            topics: ["docker"],
          },
        ],
      });
    if (path.endsWith("/timeline")) return route.fulfill({ json: [] });
    if (path.endsWith("/issues/128"))
      return route.fulfill({
        json: {
          id: 100,
          number: 128,
          title: ref.title,
          html_url: url,
          updated_at: new Date().toISOString(),
          comments: 0,
          assignees: [{ type: "User", login: "demo-assignee" }],
          labels: [],
          locked: false,
          state: "open",
        },
      });
    return route.fulfill({ status: 404, json: {} });
  });
  await click("Preferences");
  await inside("Find my first issue");
  for (const name of [
    "Python",
    "pandas",
    "Continue",
    "I have never contributed",
    "Continue",
    "Documentation",
    "Bug fixes",
    "Continue",
  ])
    await inside(name);
  await page.getByLabel("Available time").selectOption("One to three hours");
  await inside("Find issues");
  await dialog.locator("article").first().waitFor();
  await shot("shortlist");
  await inside("Why this matches");
  await dialog.getByText(/Heuristic match/).waitFor();
  await dialog.getByText("Availability evidence").waitFor();
  await esc();
  await inside("Skip guide");
  const shortcut = button("Personalize with GitHub");
  const bounds = await shortcut.boundingBox();
  assert(
    bounds &&
      bounds.y >= 0 &&
      bounds.y + bounds.height <= (page.viewportSize()?.height ?? 0),
    "Home shortcut visible without scrolling",
  );
  await shortcut.click();
  await page.getByLabel("GitHub username").fill("@tester");
  await inside("Analyze profile");
  await inside("Python");
  await inside("Docker");
  await inside("Docker");
  await page.getByLabel("Add missing skill").selectOption("pandas");
  await shot("import");
  await inside("Confirm skills");
  await page.getByText("Top picks for you").waitFor();
  await page.reload();
  await page.getByText("Top picks for you").waitFor();
  await shot("personalized");
  const first = page.locator("article").filter({ hasText: "#128" }).first();
  await first.getByText("View evidence").click();
  await inside("Check availability now");
  await dialog
    .getByText("Assigned to demo-assignee", { exact: false })
    .first()
    .waitFor();
  await dialog
    .locator(".badge")
    .getByText("Assigned", { exact: true })
    .or(dialog.locator(".badge").filter({ hasText: "Assigned" }))
    .first()
    .waitFor();
  await shot("verification");
  await dialog
    .getByText(/Competition ·/)
    .last()
    .scrollIntoViewIfNeeded();
  await shot("evidence");
  await esc();
  await nav("Saved");
  await page
    .locator("article")
    .getByText("Assigned", { exact: true })
    .first()
    .waitFor();
  await nav("Discover");
  await page.reload();
  await page.locator("article").first().waitFor();
  await first.getByText("Likely available", { exact: true }).first().waitFor();
  if (width <= 930) await click("Filters");
  const panel = width <= 930 ? dialog : page.locator("aside").first();
  await panel.getByLabel("Competition", { exact: true }).selectOption("Low");
  await panel.getByLabel("Evidence confidence").selectOption("Moderate");
  await panel.getByRole("button", { name: "Simple", exact: true }).click();
  await panel.getByText("Advanced filters active").waitFor();
  if (width <= 930) await esc();
  await click("Share search");
  const link = await page.getByLabel("Search link").inputValue();
  assert(!link.includes("Fixture") && !link.includes("tester"), "privacy");
  await esc();
  await page.evaluate(() => localStorage.removeItem("radar-demo"));
  await page.goto(link);
  await page.reload();
  await page.getByLabel(/Remove filter Evidence confidence/).waitFor();
  await click("Preferences");
  await inside("Personalize with GitHub");
  await page.getByLabel("GitHub username").fill("limited");
  await inside("Analyze profile");
  await dialog.getByText(/rate or access limit/).waitFor();
  await esc();
  await dialog.getByText("What do you work with?").waitFor();
  await esc();
  await click("Save issue");
  await nav("Saved");
  assert(
    (
      await page.locator("article .github").first().getAttribute("href")
    )?.startsWith("https://github.com/"),
    "fallback",
  );
  return width;
}
