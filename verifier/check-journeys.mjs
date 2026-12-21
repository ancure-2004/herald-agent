import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const REQUIRED_JOURNEYS = [
  "overview.journey.ts",
  "board-and-leads.journey.ts",
  "inbox-and-calls.journey.ts",
];

const SCREENS_REF = "tests/ui_pass/screens/";
const journeysDir = resolve(import.meta.dirname, "journeys");

let failed = false;

for (const name of REQUIRED_JOURNEYS) {
  const filePath = resolve(journeysDir, name);
  if (!existsSync(filePath)) {
    console.error(`Missing journey file: verifier/journeys/${name}`);
    failed = true;
    continue;
  }

  const content = readFileSync(filePath, "utf8");
  if (!content.includes(SCREENS_REF)) {
    console.error(
      `Journey verifier/journeys/${name} does not reference ${SCREENS_REF}`
    );
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}

console.log(
  `OK: ${REQUIRED_JOURNEYS.length} journey files exist and reference ${SCREENS_REF}`
);
