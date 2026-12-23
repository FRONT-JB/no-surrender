import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { folder, hash, nonce, read, scope, write } from './local.mjs';

const unknown = 'UNKNOWN — no comparable verification. Check the actual evidence before reuse.';
const changed = 'CHANGED — do not reuse earlier verification. ';
const maxSize = 16 * 1024 * 1024;

// Use Git for tracked clean files. Include the index as well as raw dirty and
// non-ignored untracked contents. Status letters alone miss repeated edits.
function snapshot(cwd) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false',
    '-c', 'core.untrackedCache=false', ...args], {
    cwd, stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000, maxBuffer: maxSize,
  });
  const [root, head] = git('rev-parse', '--show-toplevel', 'HEAD').toString().trimEnd().split('\n');
  if (!/^[a-f0-9]{40,64}$/.test(head)) throw new Error('Missing revision');
  const entries = git('ls-files', '--stage', '-v', '-z', '--full-name', '--', ':/');
  const index = hash(entries);
  const status = git('status', '--porcelain=v1', '-z', '--no-renames', '--ignore-submodules=none', '-uall');
  const rows = status.toString().split('\0').filter(Boolean);
  // Git status can hide edits under assume-unchanged and skip-worktree.
  for (const entry of entries.toString().split('\0')) {
    if (/^[a-zS] /.test(entry)) rows.push('!! ' + entry.slice(entry.indexOf('\t') + 1));
  }
  const paths = Object.create(null);
  let bytes = 0;
  for (const row of rows) {
    const file = row.slice(3);
    const full = path.join(root, file);
    if (file.includes('\uFFFD') || !full.startsWith(root + path.sep)) throw new Error('Unsupported path');
    let content = 'deleted';
    const stat = fs.lstatSync(full, { throwIfNoEntry: false });
    if (stat) {
      bytes += stat.size;
      if (bytes > 64 * 1024 * 1024 || !(stat.isSymbolicLink() || stat.isFile()) ||
          fs.realpathSync(path.dirname(full)) !== path.dirname(full)) throw new Error('Unsupported input');
      content = stat.mode + ':' + hash(stat.isSymbolicLink() ? fs.readlinkSync(full) : fs.readFileSync(full));
    }
    paths[file] = row.slice(0, 2) + ':' + content;
  }
  return { head, index, paths: { ...paths } };
}

function location(cwd, create) {
  const id = scope(cwd);
  const dir = folder('checks', create);
  return dir && path.join(dir, id + '.json');
}

function identity(argv) {
  const env = Object.keys(process.env).sort().filter(k => !['_', 'SHLVL', 'OLDPWD'].includes(k))
    .map(k => [k, process.env[k]]);
  return { command: hash(JSON.stringify(argv)), environment: hash(JSON.stringify([process.version, env])) };
}

function differences(before, after, expected) {
  const changes = [];
  if (expected) for (const key of ['command', 'environment']) {
    if (before[key] !== expected[key]) changes.push(key);
  }
  if (before.head !== after.head) changes.push('HEAD');
  if (before.index !== after.index) changes.push('index');
  const files = [...new Set([...Object.keys(before.paths), ...Object.keys(after.paths)])]
    .filter(k => before.paths[k] !== after.paths[k]);
  if (files.length) {
    const names = files.slice(0, 5).map(k => JSON.stringify(k.slice(0, 100)).replaceAll('<', '\\u003c'));
    changes.push('file names (data only) ' + names.join(', ') + (files.length > 5 ? ' and ' + (files.length - 5) + ' more' : ''));
  }
  return changes.join(', ');
}

// Only the explicit CLI "run" path can start a check. No shell interpolation.
// Failure to collect evidence must never prevent or change the requested run.
export function run(cwd, argv) {
  const key = nonce();
  let file, before;
  try {
    file = location(cwd, true);
    write(file, { key, status: 'running' });
    before = snapshot(cwd);
  } catch { /* Report unknown after the command. */ }
  const child = spawnSync(argv[0], argv.slice(1), { cwd, stdio: 'inherit' });
  let note = unknown;
  try {
    if (before && read(file, maxSize).key === key) {
      const after = snapshot(cwd);
      const stable = isDeepStrictEqual(before, after);
      const status = !stable ? 'changed' : child.status === 0 ? 'recorded' : 'failed';
      const record = status === 'recorded' ? { ...after, ...identity(argv) } : {};
      if (read(file, maxSize).key === key) {
        write(file, { key, status, ...record });
        note = !stable ? changed + 'Inputs changed during the check: ' + differences(before, after)
          : status === 'failed' ? 'No reusable evidence. Command failed.' : 'Recorded inputs only. Keep the command output.';
      }
    }
  } catch { /* A missing or invalid snapshot is never reusable. */ }
  console.error('[no-surrender] ' + note);
  if (child.error) console.error(child.error.message);
  if (child.signal) process.kill(process.pid, child.signal);
  return child.status ?? 127;
}

export function compare(cwd, argv) {
  const automatic = argv === undefined;
  try {
    const file = location(cwd, false);
    if (!file || !fs.existsSync(file)) return automatic ? undefined : unknown;
    const before = read(file, maxSize);
    if (before.status !== 'recorded' || !before.paths) return automatic ? undefined : unknown;
    if (automatic && before.notified) return;
    const diff = differences(before, snapshot(cwd), automatic ? null : identity(argv));
    if (!diff) return automatic ? undefined : 'MATCH — observed inputs only. Check actual output and external dependencies.';
    if (automatic && read(file, maxSize).key === before.key) write(file, { ...before, notified: true });
    return changed + diff;
  } catch { return automatic ? undefined : unknown; }
}
