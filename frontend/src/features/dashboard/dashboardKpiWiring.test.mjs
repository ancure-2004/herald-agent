import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { computeWindowCounts, computeWindowKpiDelta } from "./kpiDeltas.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-29T12:00:00.000Z");

const daysAgo = (days) => new Date(NOW.getTime() - days * DAY_MS).toISOString();

test("window counts split records into 0-30d current and 31-60d previous windows", () => {
  const records = [
    { id: 1, created_at: daysAgo(1) },
    { id: 2, created_at: daysAgo(15) },
    { id: 3, created_at: daysAgo(30) },
    { id: 4, created_at: daysAgo(31) },
    { id: 5, created_at: daysAgo(59) },
    { id: 6, created_at: daysAgo(61) }, // outside 60d window
    { id: 7, created_at: null }, // missing timestamp
    { id: 8, created_at: "not-a-date" }, // invalid timestamp
  ];

  const counts = computeWindowCounts(records, (r) => r.created_at, NOW);
  assert.deepEqual(counts, { current: 3, previous: 2 });

  const delta = computeWindowKpiDelta(records, (r) => r.created_at, NOW);
  assert.equal(delta.direction, "up");
  assert.equal(delta.percentage, 50);
  assert.equal(delta.label, "↑ 50%");
});

test("empty array produces zero baseline without NaN or Infinity", () => {
  const counts = computeWindowCounts([], (r) => r.created_at, NOW);
  assert.deepEqual(counts, { current: 0, previous: 0 });

  const delta = computeWindowKpiDelta([], (r) => r.created_at, NOW);
  assert.equal(delta.direction, "flat");
  assert.equal(delta.percentage, 0);
  assert.equal(delta.label, "—");
  assert.equal(delta.label.includes("NaN"), false);
  assert.equal(delta.label.includes("Infinity"), false);
});

test("only current-window records produce New delta without NaN or Infinity", () => {
  const records = [
    { id: 1, created_at: daysAgo(2) },
    { id: 2, created_at: daysAgo(10) },
  ];

  const delta = computeWindowKpiDelta(records, (r) => r.created_at, NOW);
  assert.equal(delta.direction, "new");
  assert.equal(delta.percentage, null);
  assert.equal(delta.label, "New");
  assert.equal(delta.label.includes("NaN"), false);
  assert.equal(delta.label.includes("Infinity"), false);
});

test("DashboardView wires all four delta props into DashboardKpiRow", () => {
  const source = fs.readFileSync(path.join(__dirname, "DashboardView.tsx"), "utf8");
  assert.match(source, /totalDelta=/);
  assert.match(source, /walkthroughsDelta=/);
  assert.match(source, /outreachDelta=/);
  assert.match(source, /followUpDelta=/);
});
