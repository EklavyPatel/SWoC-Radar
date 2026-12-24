import type { Page } from "@playwright/test";
export async function upgrade(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  page.setDefaultTimeout(6500);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  const dialog = page.getByRole("dialog").last();
  const inside = (name: string) =>
    dialog.getByRole("button", { name, exact: true }).first().click();
  const check = async () => {
    if (
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth > innerWidth ||
          [...document.querySelectorAll("dialog[open]")].some(
            (d) => d.scrollWidth > d.clientWidth + 1,
          ),
      )
    )
      throw Error("Overflow at " + width);
  };
  await check();
  for (const name of ["Find my first issue", "Personalize with GitHub"]) {
    const b = await button(name).boundingBox();
    if (
      !b ||
      b.y < 0 ||
      b.y + b.height > height ||
      b.x < 0 ||
      b.x + b.width > width
    )
      throw Error("Hidden shortcut " + name);
  }
  await button("Find my first issue").focus();
  await page.keyboard.press("Enter");
  for (const n of [
    "Python",
    "pandas",
    "Continue",
    "I have never contributed",
    "Continue",
    "Bug fixes",
    "Continue",
  ])
    await inside(n);
  await page.getByLabel("Available time").selectOption("One to three hours");
  await inside("Find issues");
  await dialog.getByText("Strong matches").waitFor();
  if ((await dialog.locator("article").count()) !== 2)
    throw Error("Expected two strong matches");
  await dialog.locator(".pickReason summary").first().click();
  await dialog.locator(".pickReason p").first().waitFor();
  for (const reason of await dialog.locator(".pickReason p").allTextContents())
    if (
      !/Python/.test(reason) ||
      !/pandas/.test(reason) ||
      !/Time estimate unavailable/.test(reason)
    )
      throw Error(reason);
  await check();
  await inside("Skip guide");
  await page.waitForFunction(() =>
    document.activeElement?.textContent?.includes("Find my first issue"),
  );
  await button("Personalize with GitHub").click();
  let gets = 0;
  await page.route("https://api.github.com/**", async (r) => {
    if (r.request().method() !== "GET") throw Error("Only GET allowed");
    gets++;
    const path = new URL(r.request().url()).pathname;
    const owner = { login: "tester", type: "User" };
    if (path.endsWith("/repos"))
      return r.fulfill({
        json: [
          {
            name: "sample",
            owner,
            private: false,
            archived: false,
            fork: false,
            language: "Python",
          },
        ],
      });
    if (path.endsWith("/languages"))
      return r.fulfill({ json: { CSS: 50, Python: 50 } });
    if (path.endsWith("/timeline")) return r.fulfill({ json: {} });
    if (path.endsWith("/issues/128"))
      return r.fulfill({
        json: {
          id: 100,
          number: 128,
          title: "Handle missing values in CSV imports",
          html_url: "https://github.com/data-garden/leaf/issues/128",
          updated_at: new Date().toISOString(),
          comments: 0,
          assignees: [],
          labels: [],
          locked: false,
          state: "open",
        },
      });
    return r.fulfill({ json: owner });
  });
  await page.getByLabel("GitHub username").fill("tester");
  await page.getByLabel(/Sample language/).check();
  await inside("Analyze profile");
  await dialog.getByText(/1 of 1 eligible originals sampled/).waitFor();
  if (gets !== 3) throw Error("Sampling calls");
  for (const n of ["CSS", "CSS", "Python"]) await inside(n);
  await page.getByLabel("Add missing skill").selectOption("pandas");
  await inside("Confirm skills");
  await page.reload();
  await page
    .getByText(/Your feed is personalized for Python, pandas/)
    .waitFor();
  const search = page.getByRole("searchbox");
  await search.fill("pytest");
  await page
    .locator(".listHead strong")
    .filter({ hasText: /^1 issue$/ })
    .waitFor();
  const card = page.locator("article").filter({ hasText: "#128" }).first();
  await card.getByText(/import.py.*pytest/).waitFor();
  await card.locator(".title").click();
  await dialog
    .locator("code")
    .filter({ hasText: "import.py" })
    .first()
    .waitFor();
  await dialog.locator("pre").waitFor();
  await check();
  await page.keyboard.press("Escape");
  await card.locator(".quickVerify").click();
  await dialog.getByText(/Discussion and PR checks incomplete/).waitFor();
  if (await dialog.getByText("Likely available", { exact: true }).count())
    throw Error("Partial green");
  await page.keyboard.press("Escape");
  await search.fill("");
  if (width >= 1440) {
    await page.getByLabel("SWoC-labelled only").check();
    if (
      await page
        .locator("article")
        .filter({ hasText: "Eligibility unconfirmed" })
        .count()
    )
      throw Error("Unexpected program");
    await button("Include eligibility unconfirmed").click();
    await page.getByLabel("Prioritize SWoC-labelled issues").check();
  }
  await check();
  return width;
}
