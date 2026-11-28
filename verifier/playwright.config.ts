/**
 * The Playwright Test settings for the journeys check (checks/journeys.ts): the
 * journeys in journeys/, headless, one at a time, in the system's Google Chrome.
 * The check sets VERIFY_BASE_URL (the Verifier's own herald), VERIFY_JOURNEY_DIR
 * (the journeys' Evidence folder) and VERIFY_CHROME. This file and the journeys
 * in journeys/ import @playwright/test; tsconfig includes them, so `npm test`
 * needs the package installed (`cd verifier && npm install`).
 */
import { join } from "node:path";
import { defineConfig, test } from "@playwright/test";

const evidence = process.env.VERIFY_JOURNEY_DIR ?? join(import.meta.dirname, "journeys-out");

/** When a journey fails, capture the accessibility snapshot of the page at that moment, cut to 120 lines. */
const sym = Object.getOwnPropertySymbols(test)[0];
const impl = (test as unknown as Record<symbol, { fixtures: unknown[] }>)[sym];
if (impl && Array.isArray(impl.fixtures)) {
  impl.fixtures.push({
    fixtures: {
      _failureSnapshot: [
        async ({ page }: { page?: import("@playwright/test").Page }, use: () => Promise<void>, testInfo: import("@playwright/test").TestInfo) => {
          await use();
          if (testInfo.status !== testInfo.expectedStatus && page) {
            try {
              const snap = await page.locator("body").ariaSnapshot();
              if (snap && snap.trim().length > 0) {
                const lines = snap.split("\n").slice(0, 120);
                console.log("--- page snapshot ---");
                for (const line of lines) console.log(line);
              }
            } catch {
              // Ignore snapshot capture errors (e.g. if browser or page already closed)
            }
          }
        },
        { auto: true },
      ],
    },
    location: { file: "verifier/playwright.config.ts", line: 1, column: 1 },
  });
}

export default defineConfig({
  testDir: "journeys",
  testMatch: "*.journey.ts",
  workers: 1,
  /** One journey, at most: a missing element fails within the action and expect limits, not after the test limit. */
  timeout: 240_000,
  /** Each expect waits this long: under `next dev` a route is compiled the first time it is opened. */
  expect: { timeout: 30_000 },
  /** results.json is what the journeys check reads: which journeys passed and which were skipped (checks/journey-results.ts). */
  reporter: [["list"], ["html", { open: "never", outputFolder: join(evidence, "report") }], ["json", { outputFile: join(evidence, "results.json") }]],
  outputDir: join(evidence, "results"),
  use: {
    baseURL: process.env.VERIFY_BASE_URL,
    /** A click or fill that finds no element fails in 30 s; the first `next dev` page load may compile for minutes. */
    actionTimeout: 30_000,
    navigationTimeout: 120_000,
    headless: true,
    channel: "chrome",
    /** The check's Chrome path wins over the channel's lookup, so the run uses the Chrome the check checked for. */
    launchOptions: { executablePath: process.env.VERIFY_CHROME },
    screenshot: "on",
    trace: "retain-on-failure",
  },
});
