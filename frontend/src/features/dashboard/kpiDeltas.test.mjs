import assert from "node:assert/strict";
import test from "node:test";
import { computeKpiDelta } from "./kpiDeltas.ts";

test("positive delta: 10 -> 12 is +20% up", () => {
  const result = computeKpiDelta(12, 10);
  assert.equal(result.direction, "up");
  assert.equal(result.percentage, 20);
  assert.equal(result.label, "↑ 20%");
});

test("negative delta: 10 -> 8 is -20% down", () => {
  const result = computeKpiDelta(8, 10);
  assert.equal(result.direction, "down");
  assert.equal(result.percentage, -20);
  assert.equal(result.label, "↓ 20%");
});

test("flat delta: 5 -> 5 is 0% flat", () => {
  const result = computeKpiDelta(5, 5);
  assert.equal(result.direction, "flat");
  assert.equal(result.percentage, 0);
  assert.equal(result.label, "0%");
});

test("zero baseline with positive current: 0 -> 4 is new, no NaN/Infinity", () => {
  const result = computeKpiDelta(4, 0);
  assert.equal(result.direction, "new");
  assert.equal(result.percentage, null);
  assert.equal(result.label, "New");
  assert.equal(result.label.includes("NaN"), false);
  assert.equal(result.label.includes("Infinity"), false);
});

test("zero baseline with zero current: 0 -> 0 is flat 0%", () => {
  const result = computeKpiDelta(0, 0);
  assert.equal(result.direction, "flat");
  assert.equal(result.percentage, 0);
  assert.equal(result.label, "—");
});
