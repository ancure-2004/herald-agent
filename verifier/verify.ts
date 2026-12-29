/**
 * The Verifier's entry: runs every check in checks/ with a clean environment,
 * a throwaway database and stubs for paid AI commands, warns when the checks
 * changed tracked files (putting back the ones the checks changed), writes Evidence, and exits 0, 1 or 2.
 */
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { changedLines, changedSelection, writeChangedLog } from "./changed.ts";
import type { Check, CheckResult } from "./check.ts";
import { evidenceDir, writeLog, writeSummary } from "./evidence.ts";
import { heraldMissing, launchHerald, readyLimits, stopHerald } from "./herald.ts";
import { killAllNow, type Server } from "./launch.ts";
import { cleanEnv, refusals, writeStubs } from "./safety.ts";
import { DEFAULT_CHROME, listedJourneys } from "./checks/journeys.ts";
import { putBack, restoreFiles, snapshotFiles, trackedStatus, writeTrackedChanges } from "./tracked-files.ts";

/** The herald root: the folder holding `verify`, the parent of verifier/. */
const ROOT = join(import.meta.dirname, "..");

/**
 * Every check, found in checks/ and run in file-name order: a new check is a
 * new file there, exporting `check` (no shared list to edit, ADR 0006).
 */
async function loadChecks(): Promise<Check[]> {
  const dir = join(import.meta.dirname, "checks");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts")).sort();
  const modules = await Promise.all(files.map((f) => import(pathToFileURL(join(dir, f)).href) as Promise<{ check: Check }>));
  return modules.map((m) => m.check);
}

/** The overall exit code: 2 if any check could not run, else 1 if any failed, else 0. */
function exitCodeFor(results: CheckResult[]): number {
  if (results.some((r) => r.status === "could-not-run")) return 2;
  return results.some((r) => r.status === "fail") ? 1 : 0;
}

/** Output lines worth showing: not blank, and not npm's own `> script` header lines. */
function shownLines(output: string): string[] {
  const lines = output.split("\n").filter((l) => l.trim() !== "" && !l.startsWith("> "));
  const snapIndex = lines.findIndex((l) => l.trim() === "--- page snapshot ---");
  if (snapIndex !== -1) {
    let snapEnd = snapIndex + 1;
    while (snapEnd < lines.length && snapEnd - snapIndex <= 120 && !/^\s*(✘|\d+\)|Error:|Running |playwright output)/.test(lines[snapEnd])) {
      snapEnd++;
    }
    const pre = lines.slice(0, snapIndex);
    const snap = lines.slice(snapIndex, snapEnd);
    const post = lines.slice(snapEnd, snapEnd + SHOWN_LINES);
    return [...pre, ...snap, ...post];
  }
  return lines.slice(0, SHOWN_LINES);
}

/** Lines of a failing check's output shown on stdout. */
const SHOWN_LINES = 10;

/** Print one check's line, and for a failure its first output lines. */
function report(r: CheckResult): void {
  const tail = r.message ? ` (${r.message})` : "";
  console.log(`${r.name}: ${r.status}${tail}`);
  if (r.status === "fail") {
    for (const line of shownLines(r.output)) console.log(`  ${line}`);
  }
}

/**
 * When VERIFY_SNAPSHOT=<route> is set: starts herald as verify does,
 * opens <route>, prints the accessibility snapshot to stdout, and exits 0.
 */
async function runSnapshot(root: string, route: string, callerEnv: Record<string, string | undefined>): Promise<number> {
  const missing = heraldMissing(root);
  if (missing) {
    console.log(`verify could not run: ${missing}`);
    return 2;
  }
  const chrome = callerEnv.VERIFY_CHROME || DEFAULT_CHROME;
  if (!existsSync(chrome)) {
    console.log(`verify could not run: Google Chrome is missing at ${chrome}; install it or set VERIFY_CHROME`);
    return 2;
  }
  const runDir = mkdtempSync(join(tmpdir(), "verify-snapshot-"));
  const servers: Server[] = [];
  const runtimeSnapshot = snapshotFiles(root);
  try {
    const dir = evidenceDir(callerEnv);
    const env = cleanEnv(callerEnv, runDir, writeStubs(runDir));
    const changed = changedSelection(root, env);
    const launch = await launchHerald({ root, env, evidenceDir: dir, runDir, full: false, changed }, dir, readyLimits(env), () => {}, servers);
    if (!launch.ports) {
      console.log("verify could not run: no free port on 127.0.0.1");
      return 2;
    }
    if (launch.failure) {
      console.log(`herald failed to start: ${launch.failure.message}`);
      return 1;
    }
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch({ executablePath: chrome, headless: true });
    try {
      const page = await browser.newPage();
      const path = route.startsWith("/") ? route : `/${route}`;
      await page.goto(`http://127.0.0.1:${launch.ports.frontend}${path}`, { timeout: 120_000 });
      await page.waitForLoadState("networkidle").catch(() => {});
      const snapshot = await page.locator("body").ariaSnapshot();
      console.log(snapshot);
    } finally {
      await browser.close();
    }
    return 0;
  } finally {
    await stopHerald(servers);
    restoreFiles(root, runtimeSnapshot);
    rmSync(runDir, { recursive: true, force: true });
  }
}

/** Run the checks; returns the overall exit code. */
async function main(): Promise<number> {
  const found = refusals(ROOT);
  if (found.length > 0) {
    for (const file of found) console.log(`refused: ${file} exists in this checkout; run verify in a clean worktree`);
    return 2;
  }
  const snapshotRoute = process.env.VERIFY_SNAPSHOT?.trim();
  if (snapshotRoute !== undefined && snapshotRoute !== "") {
    return await runSnapshot(ROOT, snapshotRoute, process.env);
  }
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== "--full");
  if (unknown.length > 0) {
    console.log(`usage: ./verify [--full]  (unknown argument: ${unknown.join(" ")})`);
    return 2;
  }
  const full = args.includes("--full");
  const all = await loadChecks();
  /** A run with VERIFY_JOURNEYS (Guild's "before" run on the base commit) wants those journeys' screenshots only, so only the journeys check runs. */
  const checks = listedJourneys(process.env as Record<string, string>) ? all.filter((c) => c.name === "journeys") : all;
  const runDir = mkdtempSync(join(tmpdir(), "verify-run-"));
  try {
    const dir = evidenceDir(process.env);
    const env = cleanEnv(process.env, runDir, writeStubs(runDir));
    const changed = changedSelection(ROOT, env);
    writeChangedLog(dir, changed);
    for (const line of changedLines(changed)) console.log(line);
    const before = trackedStatus(ROOT, env);
    const runtimeSnapshot = snapshotFiles(ROOT);
    const results: CheckResult[] = [];
    try {
      for (const c of checks) results.push(await c.run({ root: ROOT, env, evidenceDir: dir, runDir, full, changed }));
    } finally {
      restoreFiles(ROOT, runtimeSnapshot);
    }
    const after = trackedStatus(ROOT, env);
    const exitCode = exitCodeFor(results);
    for (const r of results) {
      writeLog(dir, r);
      report(r);
    }
    const warning = writeTrackedChanges(before, after, dir, putBack(ROOT, before, after, env));
    if (warning) console.log(warning);
    writeSummary(dir, results, exitCode, changed);
    console.log(`evidence: ${dir}`);
    return exitCode;
  } finally {
    rmSync(runDir, { recursive: true, force: true });
  }
}

/** Run main; anything unexpected means the Verifier could not run, which is exit 2. */
async function start(): Promise<number> {
  try {
    return await main();
  } catch (error) {
    console.log(`verify could not run: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
}

/**
 * Stopped from outside (Ctrl-C, or a Gate or Runner timeout): a check's own
 * cleanup will never run, so stop every server it started now, then exit 2.
 */
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    killAllNow();
    console.log(`verify stopped by ${signal}; every server it started was stopped`);
    process.exit(2);
  });
}

process.exitCode = await start();
