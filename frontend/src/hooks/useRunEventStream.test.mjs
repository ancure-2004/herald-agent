import assert from "node:assert/strict";
import test from "node:test";
import { initialRunEventState, reduceRunEvent } from "./useRunEventStream.ts";

test("outbox.send running sets Outreach Sending badge and log line", () => {
  const base = initialRunEventState();
  const next = reduceRunEvent(base, {
    run_id: "run-1",
    kind: "outbox.send",
    status: "running",
    message: "Sending batch 1/3",
    timestamp: "2026-12-29T10:00:00Z",
    seq: 42,
  });

  assert.equal(next.activeBadge, "Outreach Sending");
  assert.equal(next.activeKind, "outbox.send");
  assert.equal(next.activeRunId, "run-1");
  assert.ok(next.lastLog);
  assert.equal(next.lastLog.service, "outreach");
  assert.equal(next.lastLog.level, "INFO");
  assert.match(next.lastLog.message, /Sending batch 1\/3/);
  assert.equal(next.lastLog.seq, 42);
});

test("demo, discover, and record running events map to expected labels", () => {
  const cases = [
    ["demo", "Demo Factory Running", "building"],
    ["discover", "Discovery Running", "discovery"],
    ["record", "Recording Walkthrough", "building"],
  ];

  for (const [kind, expectedBadge, expectedService] of cases) {
    const next = reduceRunEvent(initialRunEventState(), {
      kind,
      status: "running",
    });
    assert.equal(next.activeBadge, expectedBadge);
    assert.equal(next.activeKind, kind);
    assert.ok(next.lastLog);
    assert.equal(next.lastLog.service, expectedService);
    assert.equal(next.lastLog.level, "INFO");
  }
});

test("completed, failed, and cancelled clear the active badge", () => {
  const running = reduceRunEvent(initialRunEventState(), {
    run_id: "run-9",
    kind: "outbox.send",
    status: "running",
    message: "Dispatching messages",
  });
  assert.equal(running.activeBadge, "Outreach Sending");

  const completed = reduceRunEvent(running, {
    run_id: "run-9",
    kind: "outbox.send",
    status: "completed",
    message: "Batch finished",
  });
  assert.equal(completed.activeBadge, null);
  assert.equal(completed.activeKind, null);
  assert.equal(completed.lastLog?.level, "INFO");

  const failed = reduceRunEvent(running, {
    kind: "outbox.send",
    status: "failed",
    message: "Transport error",
  });
  assert.equal(failed.activeBadge, null);
  assert.equal(failed.lastLog?.level, "ERROR");

  const cancelled = reduceRunEvent(running, {
    kind: "outbox.send",
    status: "cancelled",
  });
  assert.equal(cancelled.activeBadge, null);
  assert.equal(cancelled.lastLog?.level, "WARN");
});

test("malformed or unknown run_event payloads return unchanged state", () => {
  const base = reduceRunEvent(initialRunEventState(), {
    kind: "demo",
    status: "running",
  });

  const invalidPayloads = [
    null,
    undefined,
    "not-an-object",
    42,
    {},
    { kind: "unknown_kind", status: "running" },
    { kind: "outbox.send", status: "bogus" },
    { kind: "demo" },
    { status: "running" },
  ];

  for (const payload of invalidPayloads) {
    const next = reduceRunEvent(base, payload);
    assert.equal(next, base);
  }
});
