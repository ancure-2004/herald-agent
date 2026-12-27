#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const DEFAULT_PORTS = [
  { name: 'backend', port: 8000 },
  { name: 'frontend', port: 3000 },
  { name: 'searxng', port: 8080 },
];

const RECOMMENDED_ENV_KEYS = [
  'DRY_MODE',
  'BACKEND_PORT',
  'FRONTEND_PORT',
  'SEARXNG_PORT',
  'NEXT_PUBLIC_API_BASE_URL',
  'SECRET_KEY',
  'DATABASE_URL',
];

function parseArgs(argv) {
  const opts = {
    command: null,
    dir: process.cwd(),
    nonInteractive: false,
    json: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--non-interactive') {
      opts.nonInteractive = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--dir') {
      const next = argv[i + 1];
      if (!next) {
        throw new Error('Missing value for --dir');
      }
      opts.dir = next;
      i += 1;
    } else if (arg.startsWith('--dir=')) {
      opts.dir = arg.slice('--dir='.length);
    } else if (!arg.startsWith('-') && opts.command === null) {
      opts.command = arg;
    }
  }

  return opts;
}

function printHelp() {
  process.stdout.write(
    [
      'Usage: herald-agent <command> [options]',
      '',
      'Commands:',
      '  init      Auto-detect Docker or local Python/Node and scaffold .env (DRY_MODE=true)',
      '  start     Launch an existing Herald install without re-cloning',
      '  update    Pull latest changes (git pull --ff-only), refresh deps, check DB migrations',
      '  doctor    Check Node, Python, Docker, .env, ports, and MCP presence',
      '',
      'Options:',
      '  --dir <path>        Target Herald directory (default: current directory)',
      '  --non-interactive   Run init without prompts',
      '  --json              Output doctor report as JSON',
      '  --dry-run           Show planned actions without executing them',
      '  -h, --help          Show this help message',
      '',
    ].join('\n'),
  );
}

function probeCommand(cmd, args) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000 });
  if (result.error || result.status !== 0) {
    return { available: false, version: null };
  }
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  const firstLine = output.split('\n')[0] || '';
  return { available: true, version: firstLine || null };
}

function parseVersion(raw) {
  if (!raw) return null;
  const match = raw.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] || 0),
  };
}

function checkPort(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => {
      resolve({ port, inUse: true });
    });
    server.once('listening', () => {
      server.close(() => resolve({ port, inUse: false }));
    });
    server.listen(port, '127.0.0.1');
  });
}

function detectRuntime() {
  const nodeVersion = process.versions.node;
  const nodeParsed = parseVersion(nodeVersion);
  const nodeOk = Boolean(nodeParsed && nodeParsed.major >= 20);

  const docker = probeCommand('docker', ['--version']);
  let python = probeCommand('python3', ['--version']);
  if (!python.available) {
    python = probeCommand('python', ['--version']);
  }
  const pythonParsed = parseVersion(python.version);
  const pythonOk = Boolean(
    pythonParsed && (pythonParsed.major > 3 || (pythonParsed.major === 3 && pythonParsed.minor >= 12)),
  );

  let mode = 'local';
  if (docker.available) {
    mode = 'docker';
  }

  return {
    mode,
    node: { ok: nodeOk, version: nodeVersion, required: '>=20' },
    python: { ok: pythonOk, available: python.available, version: python.version, required: '>=3.12' },
    docker: { ok: docker.available, available: docker.available, version: docker.version },
  };
}

function checkEnvFile(targetDir) {
  const envPath = path.join(targetDir, '.env');
  if (!fs.existsSync(envPath)) {
    return {
      exists: false,
      path: envPath,
      dryMode: null,
      keys: [],
      missingRecommended: [...RECOMMENDED_ENV_KEYS],
    };
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const entries = new Map();
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim();
    entries.set(key, value);
  }

  const missingRecommended = RECOMMENDED_ENV_KEYS.filter((k) => !entries.has(k));
  const dryModeValue = entries.get('DRY_MODE');
  return {
    exists: true,
    path: envPath,
    dryMode: dryModeValue ?? null,
    keys: [...entries.keys()],
    missingRecommended,
  };
}

function checkMcp(targetDir) {
  const candidates = [
    path.join(targetDir, 'backend', 'mcp'),
    path.join(targetDir, 'backend', 'app', 'mcp.py'),
    path.join(targetDir, 'backend', 'app', 'mcp'),
  ];
  const found = candidates.find((p) => fs.existsSync(p)) || null;
  return { present: Boolean(found), path: found };
}

function cmdInit(opts) {
  const targetDir = path.resolve(opts.dir);
  fs.mkdirSync(targetDir, { recursive: true });

  const runtime = detectRuntime();
  const envPath = path.join(targetDir, '.env');

  if (!fs.existsSync(envPath)) {
    const envLines = [
      '# Herald environment configuration (generated by herald-agent init)',
      'DRY_MODE=true',
      `HERALD_MODE=${runtime.mode}`,
      'ENVIRONMENT=production',
      'DEBUG=false',
      'BACKEND_PORT=8000',
      'FRONTEND_PORT=3000',
      'SEARXNG_PORT=8080',
      'NEXT_PUBLIC_API_BASE_URL=http://localhost:8000',
      'NEXT_TELEMETRY_DISABLED=1',
      'SECRET_KEY=change-this-in-production-to-a-secure-random-32-char-string',
      'DATABASE_URL=sqlite:////data/personal_os.db',
      'DEMO_ENGINE_BASE_URL=http://localhost:3001',
      '',
    ];
    fs.writeFileSync(envPath, envLines.join('\n'), 'utf8');
  }

  process.stdout.write(
    [
      `Initialized Herald configuration in ${targetDir}`,
      `mode: ${runtime.mode}`,
      `env: ${envPath}`,
      'DRY_MODE=true (safe default enabled)',
      `Next: npx herald-agent start --dir ${targetDir}`,
      '',
    ].join('\n'),
  );
  return 0;
}

function cmdStart(opts) {
  const targetDir = path.resolve(opts.dir);
  const envPath = path.join(targetDir, '.env');
  const composePath = path.join(targetDir, 'docker-compose.yml');
  const startScriptPath = path.join(targetDir, 'start.sh');

  const isInitialized =
    fs.existsSync(envPath) || fs.existsSync(composePath) || fs.existsSync(startScriptPath);

  if (!isInitialized) {
    process.stderr.write(
      `No Herald installation found in ${targetDir}.\nRun "herald-agent init --dir ${targetDir}" first.\n`,
    );
    return 1;
  }

  const runtime = detectRuntime();
  if (fs.existsSync(composePath) && runtime.docker.available) {
    if (opts.dryRun) {
      process.stdout.write(`Would run: docker compose up -d (cwd: ${targetDir})\n`);
      return 0;
    }
    const res = spawnSync('docker', ['compose', 'up', '-d'], {
      cwd: targetDir,
      stdio: 'inherit',
    });
    return res.status ?? 1;
  }

  if (fs.existsSync(startScriptPath)) {
    if (opts.dryRun) {
      process.stdout.write(`Would run: bash start.sh (cwd: ${targetDir})\n`);
      return 0;
    }
    const res = spawnSync('bash', ['start.sh'], {
      cwd: targetDir,
      stdio: 'inherit',
    });
    return res.status ?? 1;
  }

  process.stderr.write(
    `Found .env in ${targetDir}, but no docker-compose.yml or start.sh to launch.\n`,
  );
  return 1;
}

function cmdUpdate(opts) {
  const targetDir = path.resolve(opts.dir);
  const runtime = detectRuntime();
  const hasCompose = fs.existsSync(path.join(targetDir, 'docker-compose.yml'));
  const refreshStep =
    hasCompose && runtime.docker.available
      ? 'docker compose build'
      : 'refresh Python and Node dependencies';

  if (opts.dryRun) {
    process.stdout.write(
      [
        `Planned update steps for ${targetDir}:`,
        '  1. git pull --ff-only',
        `  2. ${refreshStep}`,
        '  3. Check and apply safe DB migrations (e.g. alembic upgrade head)',
        '',
      ].join('\n'),
    );
    return 0;
  }

  const pull = spawnSync('git', ['pull', '--ff-only'], {
    cwd: targetDir,
    stdio: 'inherit',
  });
  if (pull.status !== 0) {
    return pull.status ?? 1;
  }

  if (hasCompose && runtime.docker.available) {
    const build = spawnSync('docker', ['compose', 'build'], {
      cwd: targetDir,
      stdio: 'inherit',
    });
    if (build.status !== 0) {
      return build.status ?? 1;
    }
  } else {
    process.stdout.write('Refresh local Python/Node dependencies with ./setup.\n');
  }

  process.stdout.write(
    'Note: Review and apply any safe database migrations (e.g. alembic upgrade head) before restarting.\n',
  );
  return 0;
}

async function cmdDoctor(opts) {
  const targetDir = path.resolve(opts.dir);
  const runtime = detectRuntime();
  const env = checkEnvFile(targetDir);
  const mcp = checkMcp(targetDir);
  const ports = await Promise.all(
    DEFAULT_PORTS.map(async ({ name, port }) => {
      const status = await checkPort(port);
      return { name, port, inUse: status.inUse };
    }),
  );

  const ok = runtime.node.ok && (runtime.docker.available || runtime.python.ok);
  const report = {
    ok,
    mode: runtime.mode,
    dir: targetDir,
    checks: {
      node: runtime.node,
      python: runtime.python,
      docker: runtime.docker,
      env,
      ports,
      mcp,
    },
  };

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }

  const lines = [
    `Herald Doctor (${targetDir})`,
    `  mode:   ${report.mode}`,
    `  node:   ${report.checks.node.ok ? 'ok' : 'missing/old'} (${report.checks.node.version})`,
    `  python: ${report.checks.python.ok ? 'ok' : 'missing/old'} (${report.checks.python.version || 'not found'})`,
    `  docker: ${report.checks.docker.available ? 'ok' : 'not found'} (${report.checks.docker.version || 'not found'})`,
    `  .env:   ${report.checks.env.exists ? 'found' : 'missing'} (DRY_MODE=${report.checks.env.dryMode ?? 'unset'})`,
    `  mcp:    ${report.checks.mcp.present ? `found (${report.checks.mcp.path})` : 'not found'}`,
    '  ports:',
    ...report.checks.ports.map(
      (p) => `    - ${p.port} (${p.name}): ${p.inUse ? 'in use' : 'free'}`,
    ),
    '',
  ];
  process.stdout.write(lines.join('\n'));
  return ok ? 0 : 1;
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
    return;
  }

  if (opts.help || !opts.command) {
    printHelp();
    process.exitCode = opts.command ? 0 : 1;
    return;
  }

  switch (opts.command) {
    case 'init':
      process.exitCode = cmdInit(opts);
      break;
    case 'start':
      process.exitCode = cmdStart(opts);
      break;
    case 'update':
      process.exitCode = cmdUpdate(opts);
      break;
    case 'doctor':
      process.exitCode = await cmdDoctor(opts);
      break;
    default:
      process.stderr.write(`Unknown command: ${opts.command}\n`);
      printHelp();
      process.exitCode = 1;
      break;
  }
}

await main();
