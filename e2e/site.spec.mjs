import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

let problems;
const jobs = [
  {
    name: "Build",
    conclusion: "success",
    started_at: "2026-01-01T00:00:00Z",
    completed_at: "2026-01-01T00:00:21Z",
  },
];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on(
    "console",
    (message) => message.type() === "error" && problems.push(message.text()),
  );
  // Stand in for GitHub, so a slow or busy API can't fail a release.
  await page.route("https://api.github.com/**", (route) =>
    route.fulfill({ json: { jobs } }),
  );
});

test("home page loads cleanly and fits the screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Bendi");
  await expect(page.getByLabel("Current release")).toContainText(
    "You’re looking at",
  );
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test("a bad change stops at the right stage", async ({ page }) => {
  await page.goto("/");
  const time = page.getByText("Passed in 21 s");
  await expect(time).toBeVisible();
  await page.getByRole("button", { name: "A broken link" }).click();
  await expect(page.getByRole("status")).toContainText("Stopped at Build");
  await expect(page.locator(".stopped")).toContainText("Build");
  await expect(time).toBeHidden();

  await page.getByRole("button", { name: "A good change" }).click();
  await expect(page.getByRole("status")).toContainText("it’s live");
  await expect(page.locator(".stopped")).toHaveCount(0);
});

test("a missing page gets the 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response.status()).toBe(404);
  await page.getByRole("link", { name: /Back to/ }).click();
  await expect(page).toHaveURL("/");
});

for (const colorScheme of ["light", "dark"]) {
  for (const path of ["/", "/404.html"]) {
    test(`${path} is accessible in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`),
      ).toEqual([]);
    });
  }
}
