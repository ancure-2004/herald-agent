import test from "node:test";
import assert from "node:assert/strict";
import {
  parseExclusionList,
  formatExclusionList,
  isDeviceExcluded,
  toggleDeviceExclusion,
  getOrCreateDeviceFingerprint,
  DEVICE_FINGERPRINT_STORAGE_KEY,
} from "./trackingExclusion.ts";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value));
    },
  };
}

test("parseExclusionList trims, deduplicates, and discards empty/whitespace entries", () => {
  const raw = "  127.0.0.1 , \n\n  , 10.0.0.1; 127.0.0.1 \t  ";
  assert.deepEqual(parseExclusionList(raw), ["127.0.0.1", "10.0.0.1"]);
  assert.deepEqual(parseExclusionList(["", "   ", "\t\n"]), []);
  assert.deepEqual(parseExclusionList(["dev_abc", "DEV_ABC", "dev_xyz"]), ["dev_abc", "dev_xyz"]);
});

test("formatExclusionList produces a normalized newline-separated list", () => {
  assert.equal(formatExclusionList([" 1.1.1.1 ", "", "2.2.2.2", "1.1.1.1"]), "1.1.1.1\n2.2.2.2");
});

test("toggleDeviceExclusion adds and removes current device fingerprint without duplicates", () => {
  const fp = "dev_1234";
  const initial = ["dev_other", "dev_other"];

  const added = toggleDeviceExclusion(initial, fp);
  assert.equal(added.excluded, true);
  assert.deepEqual(added.list, ["dev_other", "dev_1234"]);
  assert.equal(isDeviceExcluded(added.list, fp), true);

  const removed = toggleDeviceExclusion(added.list, fp);
  assert.equal(removed.excluded, false);
  assert.deepEqual(removed.list, ["dev_other"]);
  assert.equal(isDeviceExcluded(removed.list, fp), false);
});

test("toggleDeviceExclusion ignores empty or whitespace fingerprint", () => {
  const result = toggleDeviceExclusion(["dev_a"], "   ");
  assert.equal(result.excluded, false);
  assert.deepEqual(result.list, ["dev_a"]);
});

test("getOrCreateDeviceFingerprint generates and persists a stable device ID", () => {
  const storage = createMemoryStorage();
  const first = getOrCreateDeviceFingerprint(storage);
  assert.ok(first.length > 0);
  assert.equal(storage.getItem(DEVICE_FINGERPRINT_STORAGE_KEY), first);

  const second = getOrCreateDeviceFingerprint(storage);
  assert.equal(second, first);
});
