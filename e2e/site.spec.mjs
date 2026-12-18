import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const SERVICE = "https://glow.test";
// Built with example contact details by sample-site.mjs.
const SAMPLE = "http://localhost:4174";
const jobs = [
  {
    name: "Build",
    conclusion: "success",
    started_at: "2026-01-01T00:00:00Z",
    completed_at: "2026-01-01T00:00:21Z",
  },
];
let problems;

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
  // And for the real counter, so test runs never end up in its totals.
  await page.route(
    ({ hostname }) => hostname.endsWith(".workers.dev"),
    (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: { round: 1, delays: [25, 35], estimate: 30 },
      }),
  );
});

/** Points the built page at a stand-in counting service, and collects what it is sent. */
async function withService(page, comparison = null) {
  const sent = [];
  await page.route(`${SAMPLE}/`, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(/data-experiment="[^"]*"/, `data-experiment="${SERVICE}"`)
      .replace("https://api.github.com", `https://api.github.com ${SERVICE}`);
    await route.fulfill({ response, body });
  });
  await page.route(`${SERVICE}/**`, async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const headers = { "access-control-allow-origin": "*" };
    if (pathname === "/experiment") {
      return route.fulfill({
        headers,
        json: { round: 1, delays: [25, 35], estimate: 30 },
      });
    }
    sent.push([pathname, request.postDataJSON()]);
    return route.fulfill({
      headers,
      json: pathname === "/click" ? comparison : {},
    });
  });
  return sent;
}

for (const path of [
  "/",
  "/pipeline.html",
  "/experiment.html",
  "/privacy.html",
  "/naya-core.html",
  "/naya-flow.html",
  "/factory-tests.html",
  "/technical-writing.html",
  "/logo-design.html",
  "/404.html",
]) {
  test(`${path} loads cleanly and fits`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(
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

  for (const colorScheme of ["light", "dark"]) {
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

test("the puzzle plays, pauses, and stays still for people who prefer less motion", async ({
  page,
}) => {
  const piece = page.locator(".puzzle .piece");
  const position = () => piece.getAttribute("transform");
  const settled = async () => {
    const before = await position();
    await page.waitForTimeout(300);
    return before === (await position());
  };
  await page.goto("/");
  const button = page.locator(".puzzle button");
  await button.scrollIntoViewIfNeeded();
  const first = await position();
  await expect.poll(position).not.toBe(first);
  await button.click();
  await expect(button).toHaveAccessibleName("Play animation");
  expect(await settled()).toBe(true);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(button).toHaveAccessibleName("Play animation");
  await expect(piece).toBeVisible();
  expect(await settled()).toBe(true);
});

test("the job title flickers, settles on real titles, and can be paused", async ({
  page,
}) => {
  await page.goto("/");
  const title = page.locator(".title");
  const titles = (await title.getAttribute("data-titles")).split("|");
  await expect(title).toHaveText(titles[0]);
  await page.waitForFunction(
    (next) => document.querySelector(".title").textContent === next,
    titles[1],
  );
  await page.getByRole("button", { name: "Pause animation" }).click();
  // A flicker that had already started finishes first. After that nothing changes.
  await page.waitForTimeout(1000);
  const paused = await title.textContent();
  expect(titles).toContain(paused);
  await page.waitForTimeout(2500);
  await expect(title).toHaveText(paused);
  await expect(page.locator(".role .unseen")).toContainText(titles.at(-1));
});

test("the contrast line follows the colour behind it", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  // It only shows where the puzzle sits beside the intro.
  await expect(page.locator(".contrast")).toBeVisible({ visible: !isMobile });
  if (isMobile) return;
  const ratio = page.locator(".contrast .ratio");
  const first = await ratio.textContent();
  expect(first).toMatch(/^\d+\.\d:1$/);
  await expect(page.locator(".contrast .level")).toHaveText("AAA");
  await expect(ratio).not.toHaveText(first, { timeout: 12000 });
});

test("a project piece shows its summary beside it, then opens its page", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const piece = page.locator(".board").getByRole("link", { name: "Naya Core" });
  await expect(piece).toHaveAccessibleDescription(/background service/);
  const panel = page.locator(".callout");
  if (!isMobile) {
    await expect(panel).toHaveCSS("opacity", "0");
    // The link ignores the pointer outside its piece, so aim for the middle by hand.
    await piece.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await piece.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await expect(panel).toHaveCSS("opacity", "1");
    await expect(panel).toContainText("background service");
    const box = await panel.boundingBox();
    expect(box.x).toBeGreaterThan(x + width);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCSS("opacity", "0");
  }
  await piece.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/naya-core\.html$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Naya Core");
});

test("a bad change stops at the right stage", async ({ page }) => {
  await page.goto("/pipeline.html");
  const time = page.getByText("Passed in 21 s");
  const stopped = page.locator(".stopped");
  const result = page.locator(".result");
  // Local builds have no run to ask GitHub about.
  if (await page.locator("body").getAttribute("data-run"))
    await expect(time).toBeVisible();
  await page.getByRole("button", { name: "A broken link" }).click();
  await expect(result).toContainText("Stopped at Build");
  await expect(stopped).toContainText("Build");
  await expect(time).toBeHidden();

  await page.getByRole("button", { name: "A good change" }).click();
  await expect(result).toContainText("it’s live");
  await expect(stopped).toHaveCount(0);
});

test("a missing page gets the 404 page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response.status()).toBe(404);
  await page.getByRole("link", { name: /Back to/ }).click();
  await expect(page).toHaveURL("/");
});

test.describe("contact buttons", () => {
  test.use({
    baseURL: SAMPLE,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const copied = (page) => page.evaluate(() => navigator.clipboard.readText());

  for (const path of [
    "/",
    "/pipeline.html",
    "/experiment.html",
    "/privacy.html",
    "/404.html",
  ]) {
    test(`stay in view and accessible on ${path}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      for (const channel of ["email", "phone"]) {
        const button = page.locator(`[data-channel=${channel}]`);
        await expect(button).toBeInViewport({ ratio: 1 });
      }
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.map(({ id, nodes }) => `${id}: ${nodes[0].html}`),
      ).toEqual([]);
      expect(problems).toEqual([]);
    });
  }

  test("glow at the assigned time, and count one view and one click", async ({
    page,
  }) => {
    await page.clock.install();
    const ranges = [0, 2, 5, 9, 14, 30, 22, 12, 8, 5, 3, 2, 4];
    const sent = await withService(page, { ranges, yours: 7 });
    const ready = page.waitForResponse(`${SERVICE}/experiment`);
    await page.goto("/");
    await ready;
    const email = page.locator("[data-channel=email]");
    await expect(email).toHaveAttribute("data-value", /\+glow(25|35)@/);
    const value = await email.getAttribute("data-value");
    const delay = Number(value.match(/glow(\d+)/)[1]);

    await page.clock.runFor(20_000);
    expect(sent).toEqual([]);
    await page.clock.runFor(6_000);
    await expect.poll(() => sent).toEqual([["/view", { round: 1, delay }]]);
    await page.clock.runFor(10_000);
    await expect(page.locator(".contact")).toHaveClass(/glow/);

    await email.click();
    await expect(page.locator(".copied")).toHaveText("Copied to clipboard");
    expect(await copied(page)).toBe(value);
    const toast = page.getByRole("region", { name: "How you compare" });
    await expect(toast).toContainText(/You took [34]\d seconds/);
    await expect(toast).toContainText("quicker than 19% of the 116 clicks");
    await expect(toast.locator(".bars li")).toHaveCount(13);

    await page.locator("[data-channel=phone]").click();
    expect(sent).toHaveLength(2);
    expect(Object.keys(sent[1][1]).sort()).toEqual([
      "channel",
      "delay",
      "round",
      "seconds",
    ]);
    expect(await page.context().cookies()).toEqual([]);
    expect(
      await page.evaluate(() => localStorage.length + sessionStorage.length),
    ).toBe(0);
  });

  test("no comparison is shown until there is enough data", async ({
    page,
  }) => {
    const sent = await withService(page, null);
    await page.goto("/");
    await page.locator("[data-channel=phone]").click();
    await expect(page.locator(".copied")).toHaveText("Copied to clipboard");
    await expect.poll(() => sent.length).toBe(1);
    await expect(page.locator(".toast")).toBeHidden();
  });

  test("nothing is sent for visitors who ask not to be tracked", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true }),
    );
    await page.clock.install();
    const sent = await withService(page);
    let asked = false;
    page.on(
      "request",
      (request) => (asked ||= request.url().startsWith(SERVICE)),
    );
    await page.goto("/");
    await page.clock.runFor(31_000);
    await expect(page.locator(".contact")).toHaveClass(/glow/);
    await page.locator("[data-channel=email]").click();
    await expect(page.locator(".copied")).toHaveText("Copied to clipboard");
    expect(await copied(page)).not.toContain("+glow");
    expect(sent).toEqual([]);
    expect(asked).toBe(false);
  });
});

test("the simulator learns that earlier is better", async ({ page }) => {
  await page.goto("/experiment.html");
  const send = page.getByRole("button", { name: "Send 1,000" });
  for (let i = 0; i < 15; i++) await send.click();
  const guess = Number(
    (await page.locator(".belief").textContent()).match(/guess: ([\d.]+)/)[1],
  );
  expect(guess).toBeLessThan(30);
});
