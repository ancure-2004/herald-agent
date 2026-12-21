/**
 * Journey for the WhatsApp Inbox and Calls management views: navigates from
 * Overview to Inbox / WhatsApp, captures a screenshot, then navigates to Call
 * Briefs and captures a screenshot in tests/ui_pass/screens/.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

const SCREENS_DIR = resolve(process.cwd(), "tests/ui_pass/screens");

test("navigate Inbox and Call Briefs and capture screenshots", async ({ page }) => {
  const inboxNav = page.getByRole("button", { name: "Inbox / WhatsApp", exact: true });
  const callsNav = page.getByRole("button", { name: "Call Briefs", exact: true });

  await test.step("open herald and wait for navigation", async () => {
    await page.goto("/", { timeout: 120_000 });
    await expect(inboxNav).toBeVisible();
    await expect(callsNav).toBeVisible();
  });

  await test.step("open Inbox / WhatsApp and capture screenshot", async () => {
    await inboxNav.click();
    await expect(inboxNav).toBeVisible();
    mkdirSync(SCREENS_DIR, { recursive: true });
    await page.screenshot({
      path: resolve(SCREENS_DIR, "inbox.png"),
      fullPage: true,
    });
  });

  await test.step("open Call Briefs and capture screenshot", async () => {
    await callsNav.click();
    await expect(callsNav).toBeVisible();
    mkdirSync(SCREENS_DIR, { recursive: true });
    await page.screenshot({
      path: resolve(SCREENS_DIR, "calls.png"),
      fullPage: true,
    });
  });
});
