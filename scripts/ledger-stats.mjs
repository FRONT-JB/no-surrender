#!/usr/bin/env node
// scripts/ledger-stats.mjs — summarize a learn-ledger directory (Node.js 18+, no dependencies).
//
// Reads $LEARN_LEDGER_DIR (default ~/learn-ledger/) YYYY-MM-DD.md files and reports, for the last
// N days (default 7): total sessions, Ship count, Learn non-None vs None — delegation only,
// consecutive Learn: None streak (warning check), and the most frequent
// "Accepted without deep review" areas.
//
// Usage:
//   node scripts/ledger-stats.mjs [--days N] [--dir <path>] [--today YYYY-MM-DD] [--json]

import { readdir, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

function parseArgs(argv) {
  const opts = { days: 7, dir: null, today: null, json: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };
    if (arg === '--days') {
      const raw = value();
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1) throw new Error(`--days must be a positive integer (got "${raw}")`);
      opts.days = n;
    } else if (arg === '--dir') opts.dir = value();
    else if (arg === '--today') opts.today = value();
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return opts;
}

function usage() {
  return `ledger-stats.mjs — summarize learn-ledger (~/learn-ledger/YYYY-MM-DD.md) (Node.js 18+, no dependencies)

Usage:
  node scripts/ledger-stats.mjs [options]

Options:
  --days <N>           Look back N days including today (default: 7)
  --dir <path>         Ledger directory (default: $LEARN_LEDGER_DIR, else ~/learn-ledger)
  --today <YYYY-MM-DD> Override "today" for the date window (testing)
  --json               Print the summary as JSON
  --help, -h           Show this help

Reported:
  - total sessions across the YYYY-MM-DD.md files in the window
  - Ship count (sessions with a non-empty, non-None Ship field)
  - Learn non-None vs "None — delegation only"
  - consecutive Learn: None streak, trailing (current) and longest, in sessions and days
  - top "Accepted without deep review" areas by frequency
`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function localISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseISODate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) throw new Error(`Invalid date "${str}" (expected YYYY-MM-DD)`);
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) throw new Error(`Invalid date "${str}"`);
  return dt;
}

function addDays(date, delta) {
  const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  dt.setDate(dt.getDate() + delta);
  return dt;
}

function cleanValue(raw) {
  let v = String(raw ?? '').trim();
  v = v.replace(/^["'`]+|["'`]+$/g, '').trim();
  v = v.replace(/\s+/g, ' ');
  return v;
}

// Parse one session section: pick up "## Learn Ledger · ..." plus the labeled bullet fields.
function parseSession(sectionText, fileDate) {
  const headerMatch = sectionText.match(/^##\s+Learn Ledger\b\s*(?:·\s*([^·\n]+?))?\s*(?:·\s*(.*?))?\s*$/m);
  const headerDate = headerMatch?.[1] ? headerMatch[1].trim() : fileDate;
  const topic = headerMatch?.[2] ? headerMatch[2].trim() : '';
  const field = (name) => {
    const re = new RegExp(`^[-*]\\s+\\*\\*${name}\\*\\*\\s*:?\\s*(.*)$`, 'mi');
    const m = sectionText.match(re);
    if (!m) return null;
    const parts = [m[1].trim()];
    const rest = sectionText.slice(m.index + m[0].length).split('\n').slice(1);
    for (const line of rest) {
      if (!line.trim()) break;
      if (/^\s*([-*#>]|\d+\.)\s/.test(line) || /^\s*#{1,6}\s/.test(line)) break;
      parts.push(line.trim());
    }
    return parts.join(' ').trim();
  };

  const shipRaw = field('Ship');
  const learnRaw = field('Learn');
  const acceptedRaw = field('Accepted without deep review');

  const shipValue = cleanValue(shipRaw ?? '');
  const learnValue = cleanValue(learnRaw ?? '');
  const acceptedValue = cleanValue(acceptedRaw ?? '');

  const ship = shipValue.length > 0 && !/^none\b/i.test(shipValue);
  const learnState = learnValue.length === 0 ? 'missing' : /^none\b/i.test(learnValue) ? 'none' : 'learn';

  const acceptedAreas = [];
  if (acceptedValue.length > 0 && !/^none\b/i.test(acceptedValue)) {
    for (const piece of acceptedValue.split(/\s*(?:;|·|\|)\s*/)) {
      const area = cleanValue(piece.replace(/^[-*]\s*/, '').replace(/`/g, ''));
      if (area.length > 0 && !/^none\b/i.test(area)) acceptedAreas.push(area);
    }
  }

  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(headerDate) ? headerDate : fileDate,
    topic,
    ship,
    shipValue,
    learnState,
    learnValue,
    acceptedAreas,
  };
}

function parseLedgerFile(content, fileDate) {
  const text = content.replace(/\r\n/g, '\n');
  const matches = [...text.matchAll(/^##\s+Learn Ledger\b.*$/gm)];
  if (matches.length === 0) {
    return text.trim() ? [parseSession(text, fileDate)] : [];
  }
  const sessions = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = matches[i].index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    sessions.push(parseSession(text.slice(start, end), fileDate));
  }
  return sessions;
}

function normalizeArea(area) {
  return area.toLowerCase().replace(/[`*_"']/g, '').replace(/\s+/g, ' ').trim();
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}\n`);
    console.error(usage());
    process.exitCode = 2;
    return;
  }
  if (opts.help) {
    console.log(usage());
    return;
  }

  const dir = path.resolve(opts.dir || process.env.LEARN_LEDGER_DIR || path.join(os.homedir(), 'learn-ledger'));
  const today = opts.today ? parseISODate(opts.today) : parseISODate(localISODate(new Date()));
  const windowStart = addDays(today, -(opts.days - 1));
  const startKey = localISODate(windowStart);
  const endKey = localISODate(today);

  let entries;
  try {
    entries = await readdir(dir);
  } catch (err) {
    console.error(`Error: cannot read ledger directory ${dir} (${err.code || err.message})`);
    process.exitCode = 1;
    return;
  }

  const files = entries
    .map((name) => ({ name, m: /^(\d{4}-\d{2}-\d{2})\.md$/.exec(name) }))
    .filter(({ m }) => m && m[1] >= startKey && m[1] <= endKey)
    .sort((a, b) => a.m[1].localeCompare(b.m[1]));

  const sessions = [];
  for (const { name, m } of files) {
    const content = await readFile(path.join(dir, name), 'utf8');
    for (const session of parseLedgerFile(content, m[1])) sessions.push({ ...session, file: name });
  }
  sessions.sort((a, b) => (a.date === b.date ? 0 : a.date.localeCompare(b.date)));

  const total = sessions.length;
  const shipCount = sessions.filter((s) => s.ship).length;
  const learnCount = sessions.filter((s) => s.learnState === 'learn').length;
  const noneCount = sessions.filter((s) => s.learnState === 'none').length;
  const missingCount = sessions.filter((s) => s.learnState === 'missing').length;

  // Trailing streak: consecutive most-recent sessions whose Learn is None.
  let trailingSessions = 0;
  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    if (sessions[i].learnState === 'none') trailingSessions += 1;
    else break;
  }
  const trailingDays = new Set(sessions.slice(sessions.length - trailingSessions).map((s) => s.date)).size;

  // Longest streak of consecutive Learn: None sessions anywhere in the window.
  let longestSessions = 0;
  let longestDays = 0;
  let runSessions = 0;
  let runDates = new Set();
  for (const s of sessions) {
    if (s.learnState === 'none') {
      runSessions += 1;
      runDates.add(s.date);
      longestSessions = Math.max(longestSessions, runSessions);
      longestDays = Math.max(longestDays, runDates.size);
    } else {
      runSessions = 0;
      runDates = new Set();
    }
  }

  // Most frequent "Accepted without deep review" areas.
  const areaCounts = new Map();
  for (const s of sessions) {
    for (const area of s.acceptedAreas) {
      const key = normalizeArea(area);
      if (!key) continue;
      if (!areaCounts.has(key)) areaCounts.set(key, { count: 0, label: area });
      areaCounts.get(key).count += 1;
    }
  }
  const topAreas = [...areaCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, 5);

  const warn = trailingSessions >= 2;
  const pct = (n) => (total === 0 ? '0%' : `${Math.round((n / total) * 100)}%`);

  const summary = {
    directory: dir,
    window: { from: startKey, to: endKey, days: opts.days },
    files: files.map((f) => f.name),
    sessions: total,
    ship: shipCount,
    learn: { nonNone: learnCount, noneDelegationOnly: noneCount, missingLearnField: missingCount },
    streak: {
      trailingSessions,
      trailingDays,
      longestSessions,
      longestDays,
      warning: warn,
    },
    topAcceptedWithoutDeepReview: topAreas.map((a) => ({ area: a.label, count: a.count })),
  };

  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log(`Learn Ledger Stats — ${startKey} .. ${endKey} (last ${opts.days} day${opts.days === 1 ? '' : 's'})`);
  console.log(`Directory: ${dir}`);
  console.log('');
  console.log(`Files:    ${files.length}${files.length ? ` (${files.map((f) => f.name).join(', ')})` : ''}`);
  if (total === 0) {
    console.log('Sessions: 0 — no ledger sessions found in this window.');
    return;
  }
  console.log('');
  console.log(`Sessions:                        ${total}`);
  console.log(`Ship:                            ${shipCount} / ${total} (${pct(shipCount)})`);
  console.log(`Learn (non-None):                ${learnCount} / ${total} (${pct(learnCount)})`);
  console.log(`Learn: None — delegation only:   ${noneCount} / ${total} (${pct(noneCount)})`);
  if (missingCount > 0) console.log(`Learn field missing:             ${missingCount} / ${total}`);
  console.log('');
  console.log('Consecutive Learn: None streak');
  console.log(`  Trailing (most recent): ${trailingSessions} session(s) over ${trailingDays} day(s)`);
  console.log(`  Longest in window:      ${longestSessions} session(s) over ${longestDays} day(s)`);
  console.log(
    warn
      ? `  Status: WARN ⚠️ — ${trailingSessions} recent sessions report "Learn: None". Consider a session with your own hands on the code, or ask the agent to explain one unreviewed flow.`
      : '  Status: OK — not stuck in a delegation-only run.',
  );
  console.log('');
  console.log("Top 'Accepted without deep review' areas:");
  if (topAreas.length === 0) {
    console.log('  (none recorded)');
  } else {
    topAreas.forEach((a, idx) => console.log(`  ${idx + 1}. ${a.label} — ${a.count}×`));
  }
}

main().catch((err) => {
  console.error(`Fatal: ${err.stack || err.message}`);
  process.exitCode = 1;
});
