import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modalFile = path.resolve(__dirname, "../SettingsModal.tsx");
const sectionFile = path.resolve(__dirname, "./TrackingExclusionSection.tsx");
const helperFile = path.resolve(__dirname, "../../../lib/trackingExclusion.ts");

test("SettingsModal imports TrackingExclusionSection and stays under 380 lines", () => {
  const modalSource = fs.readFileSync(modalFile, "utf8");
  const lines = modalSource.split(/\r?\n/).length;

  assert.match(modalSource, /import\s+\{\s*TrackingExclusionSection\s*\}\s+from\s+["']\.\/modal\/TrackingExclusionSection["']/);
  assert.match(modalSource, /<TrackingExclusionSection\b/);
  assert.ok(lines < 380, `Expected SettingsModal.tsx to be under 380 lines, got ${lines}`);
});

test("TrackingExclusionSection owns tracking exclusion labels, inputs, and callbacks", () => {
  assert.ok(fs.existsSync(sectionFile), "Expected TrackingExclusionSection.tsx to exist");
  const sectionSource = fs.readFileSync(sectionFile, "utf8");

  assert.match(sectionSource, /Tracking Exclusion List/);
  assert.match(sectionSource, /Excluded IP addresses/);
  assert.match(sectionSource, /Excluded device fingerprints/);
  assert.match(sectionSource, /onToggleThisDevice|handleToggleThisDevice/);
});

test("parseExclusionList and formatExclusionList handle comma-separated, trimmed, and empty inputs", async () => {
  const helper = await import(helperFile);

  assert.deepEqual(helper.parseExclusionList(""), []);
  assert.deepEqual(helper.parseExclusionList("   , ; \n "), []);
  assert.deepEqual(
    helper.parseExclusionList(" 127.0.0.1 , 10.0.0.1 ; 127.0.0.1\n192.168.1.1 "),
    ["127.0.0.1", "10.0.0.1", "192.168.1.1"]
  );
  assert.equal(
    helper.formatExclusionList([" 127.0.0.1 ", "10.0.0.1", "127.0.0.1"]),
    "127.0.0.1\n10.0.0.1"
  );
});
