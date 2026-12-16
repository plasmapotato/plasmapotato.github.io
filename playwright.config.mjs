import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:4173", trace: "on-first-retry" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  // Tests whatever is in dist/. It never rebuilds, so CI tests the files it will deploy.
  webServer: [
    {
      command: "node scripts/serve.mjs",
      url: "http://localhost:4173",
    },
    { command: "node e2e/sample-site.mjs", url: "http://localhost:4174" },
  ],
});
