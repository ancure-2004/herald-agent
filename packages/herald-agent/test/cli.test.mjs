import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/herald-agent.mjs');

function runCli(args, cwd) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 15000,
  });
}

test('doctor --json outputs valid JSON checking node, python, docker, env, and ports', () => {
  const result = runCli(['doctor', '--json']);
  assert.equal(result.status, 0, `stderr: ${result.stderr}`);

  const report = JSON.parse(result.stdout);
  assert.equal(typeof report.ok, 'boolean');
  assert.ok(report.checks, 'expected checks object');
  assert.ok(report.checks.node, 'expected node check');
  assert.ok(report.checks.python, 'expected python check');
  assert.ok(report.checks.docker, 'expected docker check');
  assert.ok(report.checks.env, 'expected env check');
  assert.ok(Array.isArray(report.checks.ports), 'expected ports array');
  assert.ok(report.checks.ports.length >= 2, 'expected at least backend and frontend ports');
});

test('init --dir <tmp> --non-interactive scaffolds .env with DRY_MODE=true and detects mode', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'herald-init-'));
  try {
    const result = runCli(['init', '--dir', tmpDir, '--non-interactive']);
    assert.equal(result.status, 0, `stderr: ${result.stderr}`);

    const envPath = path.join(tmpDir, '.env');
    assert.ok(fs.existsSync(envPath), 'expected .env to be created');
    const envContent = fs.readFileSync(envPath, 'utf8');
    assert.match(envContent, /^DRY_MODE=true$/m);
    assert.match(result.stdout, /mode:\s*(docker|local)/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('update --dry-run exits 0 and describes update steps', () => {
  const result = runCli(['update', '--dry-run']);
  assert.equal(result.status, 0, `stderr: ${result.stderr}`);
  assert.match(result.stdout, /git pull --ff-only/);
  assert.match(result.stdout, /migration/i);
});

test('start --dir <empty-tmp> exits non-zero and tells user to run init', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'herald-empty-'));
  try {
    const result = runCli(['start', '--dir', tmpDir]);
    assert.notEqual(result.status, 0, 'expected non-zero exit code');
    assert.match(result.stderr, /init/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
