#!/usr/bin/env node
/**
 * Start API + Admin + Flutter web-server (no browser auto-launch), stream logs.
 * Keys: a=api · w=admin · m=mobile · r=all · q/Ctrl+C=stop
 */
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = path.join(root, 'apps', 'mobile');
const isWin = process.platform === 'win32';

const reset = '\x1b[0m';
const dim = '\x1b[2m';
const bold = '\x1b[1m';

/** @typedef {{ name: string, key: string, color: string, url: string, command: string, args: string[], cwd?: string }} App */

/** @type {App[]} */
const apps = [
  {
    name: 'api',
    key: 'a',
    color: '\x1b[36m',
    url: 'http://localhost:3000/api/v1',
    command: 'npm',
    args: ['run', 'start:dev', '-w', 'apps/api'],
  },
  {
    name: 'admin',
    key: 'w',
    color: '\x1b[35m',
    url: 'http://localhost:5173',
    command: 'npm',
    args: ['run', 'dev', '-w', 'apps/admin'],
  },
  {
    name: 'mobile',
    key: 'm',
    color: '\x1b[33m',
    url: 'http://127.0.0.1:8080',
    command: 'flutter',
    args: [
      'run',
      '-d',
      'web-server',
      '--web-hostname=127.0.0.1',
      '--web-port=8080',
      '--dart-define=API_BASE=http://127.0.0.1:3000/api/v1',
    ],
    cwd: mobileDir,
  },
];

const keyToApp = new Map(apps.map((app) => [app.key, app]));

/** @type {Map<string, import('node:child_process').ChildProcess>} */
const children = new Map();
let shuttingDown = false;
/** @type {Set<string>} */
const restarting = new Set();

function log(msg) {
  process.stdout.write(`${bold}${msg}${reset}\n`);
}

function printUrls() {
  log('\n── App URLs ──────────────────────────');
  for (const app of apps) {
    process.stdout.write(
      `  ${app.color}${app.name.padEnd(8)}${reset} ${app.url}  ${dim}(${app.key})${reset}\n`,
    );
  }
  log('──────────────────────────────────────');
  process.stdout.write(
    `${dim}Restart: ${reset}${bold}a${reset}${dim}=api · ${reset}${bold}w${reset}${dim}=admin · ${reset}${bold}m${reset}${dim}=mobile · ${reset}${bold}r${reset}${dim}=all · ${reset}${bold}q${reset}${dim}/Ctrl+C=stop${reset}\n\n`,
  );
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (isWin) {
      spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      try {
        process.kill(-pid, 'SIGTERM');
      } catch {
        process.kill(pid, 'SIGTERM');
      }
    }
  } catch {
    // already gone
  }
}

/** @type {Map<string, string>} */
const lineBuf = new Map();

function writePrefixed(name, color, chunk, stream) {
  const key = `${name}:${stream === process.stderr ? 'err' : 'out'}`;
  const text = (lineBuf.get(key) ?? '') + chunk.toString();
  const parts = text.split(/\r?\n/);
  lineBuf.set(key, parts.pop() ?? '');
  for (const line of parts) {
    stream.write(`${color}[${name}]${reset} ${line}\n`);
  }
}

function flushPrefixed(name, color, stream) {
  const key = `${name}:${stream === process.stderr ? 'err' : 'out'}`;
  const rest = lineBuf.get(key);
  if (rest) {
    stream.write(`${color}[${name}]${reset} ${rest}\n`);
    lineBuf.delete(key);
  }
}

function quoteWin(arg) {
  if (!/[\s"]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

function startApp(app) {
  const opts = {
    cwd: app.cwd ?? root,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: !isWin,
    windowsHide: true,
  };
  // Windows: .cmd/.bat need a shell (bare spawn → EINVAL on Node 20+).
  const child = isWin
    ? spawn([app.command, ...app.args].map(quoteWin).join(' '), {
        ...opts,
        shell: true,
      })
    : spawn(app.command, app.args, opts);

  children.set(app.name, child);

  child.stdout?.on('data', (chunk) =>
    writePrefixed(app.name, app.color, chunk, process.stdout),
  );
  child.stderr?.on('data', (chunk) =>
    writePrefixed(app.name, app.color, chunk, process.stderr),
  );

  child.on('exit', (code, signal) => {
    flushPrefixed(app.name, app.color, process.stdout);
    flushPrefixed(app.name, app.color, process.stderr);
    if (children.get(app.name) === child) children.delete(app.name);
    if (!shuttingDown && !restarting.has(app.name)) {
      process.stderr.write(
        `${app.color}[${app.name}]${reset} exited (code=${code}, signal=${signal})\n`,
      );
    }
  });

  return child;
}

function startAll() {
  for (const app of apps) startApp(app);
  printUrls();
}

async function stopApp(app) {
  const child = children.get(app.name);
  if (!child) return;
  children.delete(app.name);
  killTree(child.pid);
  await new Promise((r) =>
    setTimeout(r, app.name === 'mobile' ? (isWin ? 1200 : 500) : isWin ? 800 : 400),
  );
}

async function stopAll() {
  const pending = [...children.entries()];
  children.clear();
  for (const [, child] of pending) {
    killTree(child.pid);
  }
  await new Promise((r) => setTimeout(r, isWin ? 1200 : 500));
}

async function restartApp(app) {
  if (shuttingDown || restarting.has(app.name)) return;
  restarting.add(app.name);
  log(`\n↻ Restarting ${app.name}…`);
  await stopApp(app);
  startApp(app);
  process.stdout.write(
    `  ${app.color}${app.name}${reset} ${app.url}  ${dim}(${app.key})${reset}\n\n`,
  );
  restarting.delete(app.name);
}

async function restartAll() {
  if (shuttingDown || restarting.has('*')) return;
  restarting.add('*');
  for (const app of apps) restarting.add(app.name);
  log('\n↻ Restarting all apps…');
  await stopAll();
  startAll();
  for (const app of apps) restarting.delete(app.name);
  restarting.delete('*');
}

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  log('\nStopping all apps…');
  await stopAll();
  process.exit(0);
}

function attachKeyHandler() {
  if (!process.stdin.isTTY) {
    process.stderr.write(
      `${dim}stdin is not a TTY — restart keys will not work. Run from an interactive terminal.${reset}\n`,
    );
    return;
  }
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (key) => {
    if (key === '\u0003') {
      void shutdown();
      return;
    }
    const lower = key.toLowerCase();
    if (lower === 'q') {
      void shutdown();
      return;
    }
    if (lower === 'r') {
      void restartAll();
      return;
    }
    const app = keyToApp.get(lower);
    if (app) void restartApp(app);
  });
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
process.on('SIGHUP', () => void shutdown());
process.on('exit', () => {
  for (const child of children.values()) killTree(child.pid);
});

log('Starting eSchool apps…');
attachKeyHandler();
startAll();
