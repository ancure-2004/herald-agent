/**
 * Seam tests for page snapshot on failure and VERIFY_SNAPSHOT:
 * A failing journey includes the page's accessibility snapshot in ./verify's output,
 * and VERIFY_SNAPSHOT=<route> starts the app, prints the route's snapshot, and exits 0.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, makeFixture, runVerify, setRoutes } from "./fixture.ts";

after(cleanup);

const REAL_NODE_MODULES = join(import.meta.dirname, "..", "node_modules");

/** Prepare a fixture that uses real Playwright and a test journey against fake servers. */
function setupFixture(journeyContent: string, htmlBody = '<button>Leads Table</button>') {
  const featureMap = JSON.stringify({
    features: {
      demo: { handles: ["demo"], reach: ["frontend/src/features/demo/**"] },
    },
  });
  const root = makeFixture({
    typecheck: "exit 0",
    git: true,
    featureMap,
    files: {
      "verifier/journeys/demo.journey.ts": journeyContent,
    },
  });
  // Symlink real node_modules so Playwright is available in the fixture
  const targetNodeModules = join(root, "verifier", "node_modules");
  symlinkSync(REAL_NODE_MODULES, targetNodeModules);

  // Serve html on / for the fake frontend
  setRoutes(root, {
    "/": { body: htmlBody, contentType: "text/html" },
  });
  return root;
}

test("a failing journey prints --- page snapshot --- and snapshot lines in ./verify's output", () => {
  const journey = `
import { test, expect } from "@playwright/test";

test("demo journey fails finding missing button", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "NonExistentButton" })).toBeVisible({ timeout: 1000 });
});
`;
  const root = setupFixture(journey, '<button>Leads Table</button>');
  const r = runVerify(root, [], { VERIFY_JOURNEYS: "demo" });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /--- page snapshot ---/);
  assert.match(r.stdout, /- button "Leads Table"/);
});

test("snapshot is cut to 120 lines when page has more lines", () => {
  const buttons = Array.from({ length: 150 }, (_, i) => `<button>Button ${i + 1}</button>`).join("\n");
  const journey = `
import { test, expect } from "@playwright/test";

test("demo journey fails with many elements", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "NonExistentButton" })).toBeVisible({ timeout: 1000 });
});
`;
  const root = setupFixture(journey, buttons);
  const r = runVerify(root, [], { VERIFY_JOURNEYS: "demo" });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /--- page snapshot ---/);
  // Verify snapshot lines do not exceed 120 lines
  const lines = r.stdout.split("\n");
  const snapIndex = lines.findIndex((l) => l.includes("--- page snapshot ---"));
  assert.ok(snapIndex !== -1, "page snapshot header found");
  // Find where snapshot lines end
  let snapLineCount = 0;
  for (let i = snapIndex + 1; i < lines.length; i++) {
    if (lines[i].includes("- button ")) snapLineCount++;
    else if (lines[i].includes("Error:") || lines[i].includes("playwright output") || lines[i].includes("1 failed") || lines[i].includes("› demo")) break;
  }
  assert.ok(snapLineCount <= 120, `snapshot lines count ${snapLineCount} exceeds 120`);
});

test("VERIFY_SNAPSHOT=/ exits 0 and prints the route's snapshot, running no journeys", () => {
  const journey = `
import { test, expect } from "@playwright/test";
test("journey should not run", async () => {
  throw new Error("should not run");
});
`;
  const root = setupFixture(journey, '<button>Leads Table</button>');
  const r = runVerify(root, [], { VERIFY_SNAPSHOT: "/" });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /- button "Leads Table"/);
  assert.doesNotMatch(r.stdout, /journeys:/);
});
