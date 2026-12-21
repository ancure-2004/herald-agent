/**
 * Journey for the Overview dashboard and charts: opens Herald, waits for the
 * Overview charts to finish loading on seeded data, and captures a README
 * screenshot in tests/ui_pass/screens/overview.png.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const SCREENS_DIR = resolve(process.cwd(), "tests/ui_pass/screens");

test("open Overview dashboard and capture charts screenshot", async ({ page }) => {
  const overviewNav = page.getByRole("button", { name: "Overview", exact: true });
  const leadsTable = page.getByRole("button", { name: "Leads Table", exact: true });
  const charts = page.getByTestId("overview-charts");

  await test.step("open herald and wait for the Overview screen", async () => {
    await page.goto("/", { timeout: 120_000 });
    await expect(leadsTable).toBeVisible();
    await overviewNav.click();
  });

  await test.step("wait for Overview charts to settle", async () => {
    await expect(charts).toHaveAttribute("data-state", /^(loaded|empty)$/, {
      timeout: 30_000,
    });
  });

  await test.step("capture Overview screenshot for README", async () => {
    mkdirSync(SCREENS_DIR, { recursive: true });
    await page.screenshot({
      path: resolve(SCREENS_DIR, "overview.png"),
      fullPage: true,
    });
  });
});
