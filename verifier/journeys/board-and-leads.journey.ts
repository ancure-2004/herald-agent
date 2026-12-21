/**
 * Journey for the Kanban Board and Leads Table: navigates from Overview to
 * the Kanban Board, captures a screenshot, then navigates to the Leads Table
 * and captures a screenshot in tests/ui_pass/screens/.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const SCREENS_DIR = resolve(process.cwd(), "tests/ui_pass/screens");

test("navigate Kanban Board and Leads Table and capture screenshots", async ({ page }) => {
  const boardNav = page.getByRole("button", { name: "Kanban Board", exact: true });
  const leadsTableNav = page.getByRole("button", { name: "Leads Table", exact: true });

  await test.step("open herald and wait for navigation", async () => {
    await page.goto("/", { timeout: 120_000 });
    await expect(boardNav).toBeVisible();
    await expect(leadsTableNav).toBeVisible();
  });

  await test.step("open Kanban Board and capture screenshot", async () => {
    await boardNav.click();
    await expect(boardNav).toBeVisible();
    mkdirSync(SCREENS_DIR, { recursive: true });
    await page.screenshot({
      path: resolve(SCREENS_DIR, "kanban-board.png"),
      fullPage: true,
    });
  });

  await test.step("open Leads Table and capture screenshot", async () => {
    await leadsTableNav.click();
    await expect(leadsTableNav).toBeVisible();
    mkdirSync(SCREENS_DIR, { recursive: true });
    await page.screenshot({
      path: resolve(SCREENS_DIR, "leads-table.png"),
      fullPage: true,
    });
  });
});
