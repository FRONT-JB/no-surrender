#!/usr/bin/env node
// Keep GitHub issue status in step with verified work. Git and test exit codes are the evidence.
// The local record in ~/.no-surrender/issues lets the hooks find omissions without a network call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PROGRESS = '🚧 진행 중';
const HOLD = '🙋 확인 필요';
const STATE_LABELS = [
  [PROGRESS, 'fbca04', '구현 또는 검증 중인 작업'],
  [HOLD, 'd93f0b', '사용자의 결정이나 확인을 기다리는 작업'],
];
const EXTRA_LABELS = [
  ['✨ 새 기능', '0075ca', '새로운 기능 추가'],
  ['🐛 버그', 'd73a4a', '버그 수정'],
  ['🔧 설정·빌드', 'e4e669', '빌드, 설정, 인프라'],
  ['♻️ 리팩토링', 'cfd3d7', '코드 개선, 리팩토링'],
  ['📝 문서', '0075ca', '문서 작성 및 수정'],
  ['🎨 디자인·UI', 'e99695', 'UI/UX 디자인 작업'],
  ['🧪 테스트', 'd4c5f9', '테스트 추가 및 수정'],
  ['⚡ 성능', 'f9d0c4', '성능 개선'],
  ['🔴 우선순위: 높음', 'b60205', '즉시 처리 필요'],
  ['🟡 우선순위: 중간', 'fbca04', '일반 우선순위'],
  ['🟢 우선순위: 낮음', '0e8a16', '여유있게 처리'],
];
const USAGE = `Usage: node issues.mjs <command>
  labels [--all]                         check gh access and create missing labels
  config <claude|codex>                  print the hook settings
  load <spec-issue>                      read the spec and its waypoints, start tracking
  start <WP-NN|SPEC>                     mark work as in progress
  verify <WP-NN> <ID,ID> -- <command>    run a check, then update those checkboxes
  check <WP-NN> <ID,ID> --note <text>    record approved manual evidence
  hold <WP-NN|SPEC> --reason <text>      mark work as waiting for the user
Add --spec <number> before "--" if several specs are loaded.`;

// Marks comments written by this script. They share the user's account, so the author alone cannot tell them apart.
const HELD = '<!-- no-surrender:hold -->';

const fail = message => { throw new Error(message); };
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 24);

function git(cwd, ...args) {
  const result = spawnSync('git', ['--no-optional-locks', ...args], { cwd, encoding: 'utf8', timeout: 10000 });
  return result.status === 0 ? result.stdout.trim() : null;
}

function gh(cwd, args, input) {
  const result = spawnSync('gh', args, {
    cwd, input, encoding: 'utf8', timeout: 20000, maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
  });
  if (result.error) fail('gh is unavailable: ' + result.error.message);
  if (result.status !== 0) fail('gh ' + args.slice(0, 2).join(' ') + ' failed: ' + result.stderr.trim());
  return result.stdout;
}

// --- Local record -----------------------------------------------------------

// All worktrees of one repository share a record.
function recordFile(cwd) {
  const common = git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  if (!common) return;
  return path.join(os.homedir(), '.no-surrender', 'issues', hash(fs.realpathSync(common)) + '.json');
}

const readRecord = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { specs: {} };

// Parallel implementers and hooks update the same record. Serialize them.
function locked(file, action) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const lock = file + '.lock';
  for (const end = Date.now() + 30000; ;) {
    try { fs.mkdirSync(lock); break; } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const age = Date.now() - (fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
      if (age > 120000) fs.rmSync(lock, { recursive: true, force: true });
      else if (Date.now() > end) fail('Another issue update is still running. Try again.');
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
  try {
    const record = readRecord(file);
    try { return action(record); } finally {
      fs.writeFileSync(file + '.tmp', JSON.stringify(record) + '\n', { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
    }
  } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}

// --- Issue text -------------------------------------------------------------

// Headings follow the user's language. Only IDs and the exception marks are fixed.
const box = /^(\s*[-*] \[)([ xX])(\]\s+[*(]*((?:HC|R)-\d+[a-z]?)\b)(.*)$/gm;
const exempt = /Not testable: (operating rule|external premise)/;

function criteria(body, old = {}) {
  const found = {};
  for (const [, , mark, , id, rest] of body.matchAll(box)) {
    if (found[id]) fail('Duplicate checkbox ' + id + '. Use one checkbox per ID, for example ' + id + 'a and ' + id + 'b.');
    found[id] = { at: null, ok: false, ...old[id], checked: mark !== ' ', exempt: exempt.test(rest) };
  }
  return found;
}

const tick = (body, ids, on) => body.replace(box, (line, open, mark, middle, id, rest) =>
  ids.includes(id) ? open + (on ? 'x' : ' ') + middle + rest : line);

// --- Git evidence -----------------------------------------------------------

const integration = spec => 'refs/heads/autopilot/' + spec.slug;

function tips(cwd, spec) {
  const refs = git(cwd, 'for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads/autopilot-wp/' + spec.slug + '/');
  return Object.fromEntries((refs || '').split('\n').filter(Boolean).map(line => {
    const [ref, sha] = line.split(' ');
    return [ref.match(/\/(WP-\d+)[^/]*$/)?.[1], sha];
  }));
}

// A branch point is an ancestor too. Merged work arrives from outside the first-parent line.
function merged(cwd, tip, head) {
  if (!tip || !head || git(cwd, 'merge-base', '--is-ancestor', tip, head) === null) return false;
  const line = git(cwd, 'rev-list', '--first-parent', head, '--not', tip + '^@');
  return line !== null && !line.split('\n').includes(tip);
}

const evaluated = (cwd, item, tip) => Boolean(item.at) && merged(cwd, tip, item.at);
const testable = wp => Object.entries(wp.criteria).filter(([, item]) => !item.exempt);

// --- Issue updates ----------------------------------------------------------

function setState(cwd, repo, target, state, { body, comment } = {}) {
  const at = [String(target.number), '--repo', repo];
  if (comment) gh(cwd, ['issue', 'comment', ...at, '--body-file', '-'], comment);
  if (target.state === 'closed' && state !== 'closed') gh(cwd, ['issue', 'reopen', ...at]);
  const args = ['issue', 'edit', ...at];
  if (state !== target.state) {
    for (const [name, on] of [[PROGRESS, state === 'progress'], [HOLD, state === 'hold']]) {
      const had = target.state === (name === HOLD ? 'hold' : 'progress');
      if (on) args.push('--add-label', name);
      else if (had) args.push('--remove-label', name);
    }
  }
  if (body !== undefined) args.push('--body-file', '-');
  if (args.length > 5) gh(cwd, args, body);
  if (state === 'closed' && target.state !== 'closed') gh(cwd, ['issue', 'close', ...at, '--reason', 'completed']);
  target.state = state;
}

// Close finished work. Leave rows that only the user can accept for the user.
// Passing checks never answer an open question, so an explicit hold stays until "start".
function settle(cwd, repo, wp, tip) {
  if (wp.state === 'closed' || (wp.state === 'hold' && !wp.accepting) || !tip || !testable(wp).every(([, i]) => i.checked && i.ok && evaluated(cwd, i, tip))) return;
  const waiting = Object.entries(wp.criteria).filter(([, i]) => i.exempt && !i.checked).map(([id]) => id);
  if (!waiting.length) {
    setState(cwd, repo, wp, 'closed');
    wp.closedTip = tip;
  } else if (wp.state !== 'hold') {
    setState(cwd, repo, wp, 'hold', { comment: '테스트할 수 없어 사용자의 확인이 필요한 항목입니다: ' + waiting.join(', ') +
      '\n\n확인한 뒤 본문의 체크박스를 직접 체크해 주세요.\n\n' + HELD });
    wp.accepting = true;
  }
}

// Move the label when the branch shows that work began. A manually closed issue stays closed.
function sync(cwd, repo, spec) {
  const branches = tips(cwd, spec);
  for (const [id, wp] of Object.entries(spec.wps)) {
    const tip = branches[id];
    const repaired = wp.state === 'closed' && wp.closedTip && tip !== wp.closedTip;
    if (tip && (wp.state === 'open' || repaired)) setState(cwd, repo, wp, 'progress');
  }
}

function problems(cwd, spec, report) {
  const head = git(cwd, 'rev-parse', integration(spec));
  if (!head) return [];
  const branches = tips(cwd, spec);
  const list = [];
  for (const [id, wp] of Object.entries(spec.wps)) {
    if (['closed', 'hold'].includes(wp.state) || !merged(cwd, branches[id], head)) continue;
    const missing = testable(wp).filter(([, i]) => !evaluated(cwd, i, branches[id])).map(([name]) => name);
    if (missing.length) {
      list.push(`${id} (#${wp.number}) is merged, but ${missing.join(', ')} ${missing.length > 1 ? 'have' : 'has'} no check on the merged result. ` +
        'Run issues.mjs verify on integration, or report why the evidence is missing.');
    }
  }
  const verdict = report.match(new RegExp('^## autopilot · ' + spec.slug + ' · (LANDED|HOLD)\\b', 'm'))?.[1];
  const wps = Object.entries(spec.wps);
  if (verdict === 'HOLD' && spec.state !== 'hold' && !wps.some(([, wp]) => wp.state === 'hold')) {
    list.push('The report says HOLD, but no issue shows it. Run issues.mjs hold for each blocked WP. Use hold SPEC if no WP is responsible.');
  }
  const open = wps.filter(([, wp]) => !['closed', 'hold'].includes(wp.state)).map(([id]) => id);
  if (verdict === 'LANDED' && open.length) list.push('The report says LANDED, but these issues are unfinished: ' + open.join(', ') + '.');
  if (verdict === 'LANDED' && spec.state === 'hold') list.push('The report says LANDED, but the spec issue is still on hold. Run issues.mjs start SPEC once its question is settled.');
  return list;
}

// --- Commands ---------------------------------------------------------------

function ensureLabels(cwd, repo, wanted) {
  const existing = new Set(JSON.parse(gh(cwd, ['label', 'list', '--repo', repo, '--limit', '1000', '--json', 'name'])).map(l => l.name));
  return wanted.map(([name, color, description]) => {
    if (existing.has(name)) return 'EXISTS   ' + name;
    try {
      gh(cwd, ['label', 'create', name, '--repo', repo, '--color', color, '--description', description]);
      return 'CREATED  ' + name;
    } catch (error) { return 'FAILED   ' + name + ' — ' + error.message; }
  });
}

function labels(cwd, all) {
  if (!gh(cwd, ['issue', 'create', '--help']).includes('--parent')) fail('This gh version cannot create sub-issues. Update gh.');
  const info = JSON.parse(gh(cwd, ['repo', 'view', '--json', 'nameWithOwner,visibility,hasIssuesEnabled']));
  console.log('Account    ' + gh(cwd, ['api', 'user', '--jq', '.login']).trim());
  console.log('Repository ' + info.nameWithOwner + ' (' + info.visibility + ')');
  if (!info.hasIssuesEnabled) fail('Issues are disabled for this repository.');
  const result = ensureLabels(cwd, info.nameWithOwner, all ? [...STATE_LABELS, ...EXTRA_LABELS] : STATE_LABELS);
  console.log(result.join('\n'));
  if (result.some(line => line.startsWith('FAILED'))) process.exitCode = 1;
}

// Show what was asked and what was answered since, so that a resumed run does not ask again.
function held(cwd, repo, number, user) {
  const { comments } = JSON.parse(gh(cwd, ['issue', 'view', String(number), '--repo', repo, '--json', 'comments']));
  const asked = comments.findLastIndex(c => c.body.includes(HELD));
  return [
    'Held — ' + (asked < 0 ? 'reason not recorded' : comments[asked].body.replace(HELD, '').trim()),
    ...comments.slice(asked + 1).map(c => (c.author.login === user ? 'Reply from the user (' : 'Comment from (') + c.author.login + ') — ' + c.body.trim()),
  ].join('\n');
}

function load(cwd, file, number) {
  const repo = JSON.parse(gh(cwd, ['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
  const issue = JSON.parse(gh(cwd, ['issue', 'view', number, '--repo', repo, '--json', 'title,body,state,labels']));
  const slug = issue.body.match(/^- Slug — ([a-z0-9]+(?:-[a-z0-9]+)*)\s*$/m)?.[1] ?? fail('#' + number + ' has no "- Slug — <slug>" line. Is it a spec issue?');
  const children = JSON.parse(gh(cwd, ['api', 'repos/' + repo + '/issues/' + number + '/sub_issues?per_page=100']));
  const failed = ensureLabels(cwd, repo, STATE_LABELS).filter(line => line.startsWith('FAILED'));
  if (failed.length) fail(failed.join('\n'));
  const user = gh(cwd, ['api', 'user', '--jq', '.login']).trim();
  const state = item => item.state.toLowerCase() === 'closed' ? 'closed'
    : item.labels.some(l => l.name === HOLD) ? 'hold' : item.labels.some(l => l.name === PROGRESS) ? 'progress' : 'open';

  locked(file, record => {
    const old = record.specs[number];
    const spec = { number: Number(number), slug, state: state(issue), session: null, bodyHash: hash(issue.body), wps: {} };
    const out = [`# Spec #${number} · ${slug}` + (old && old.bodyHash !== spec.bodyHash ? ' · CHANGED since the last load' : ''), issue.body];
    if (spec.state === 'hold') out.push(held(cwd, repo, number, user));
    for (const child of children) {
      const id = child.title.match(/^WP-\d+/)?.[0];
      if (!id) continue;
      if (spec.wps[id]) fail('Duplicate ' + id + ' under #' + number + '.');
      const body = child.body || '';
      const before = old?.wps[id];
      const textHash = hash(body.replace(box, (_, a, mark, b, i, rest) => a + ' ' + b + rest));
      const wp = { closedTip: before?.closedTip, accepting: before?.accepting, number: child.number, state: state(child), bodyHash: textHash, criteria: criteria(body, before?.criteria) };
      if (!Object.keys(wp.criteria).length) fail(id + ' (#' + child.number + ') has no checkbox with an HC or R ID.');
      spec.wps[id] = wp;
      out.push(`# ${child.title} · #${child.number}` + (before && before.bodyHash !== textHash ? ' · CHANGED since the last load' : ''), body);
      if (wp.state === 'hold') out.push(held(cwd, repo, child.number, user));
    }
    if (!Object.keys(spec.wps).length) fail('#' + number + ' has no WP sub-issues. Run waypoints first.');
    record.repo = repo;
    record.specs[number] = spec;
    const branches = tips(cwd, spec);
    for (const [id, wp] of Object.entries(spec.wps)) settle(cwd, repo, wp, branches[id]);
    console.log(out.join('\n\n') + '\n\n# Status\n' + status(spec));
  });
}

const status = spec => Object.entries(spec.wps).map(([id, wp]) =>
  `${id} #${wp.number} ${wp.state} · ` + Object.entries(wp.criteria).map(([name, i]) => (i.checked ? '[x] ' : '[ ] ') + name).join(' ')).join('\n');

function find(cwd, record, option) {
  const specs = Object.values(record.specs);
  if (option) return record.specs[option] ?? fail('Spec #' + option + ' is not loaded. Run load ' + option + '.');
  const slug = git(cwd, 'symbolic-ref', '--short', 'HEAD')?.match(/^autopilot(?:-wp)?\/([^/]+)/)?.[1];
  const match = specs.filter(s => s.slug === slug);
  if (match.length === 1) return match[0];
  if (specs.length === 1) return specs[0];
  return fail(specs.length ? 'Several specs are loaded. Add --spec <number>.' : 'No spec is loaded. Run load <spec-issue> first.');
}

const waypoint = (spec, id) => spec.wps[id] ?? fail(id + ' is not a waypoint of #' + spec.number + '.');

function select(wp, list) {
  const ids = (list || '').split(',').filter(Boolean);
  if (!ids.length) fail(USAGE);
  for (const id of ids) {
    if (!wp.criteria[id]) fail(id + ' is not a checkbox of #' + wp.number + '. Known: ' + Object.keys(wp.criteria).join(', '));
    if (wp.criteria[id].exempt) fail(id + ' needs user acceptance. Only the user can check it.');
  }
  return ids;
}

// Record a result only for a clean commit that is on integration and contains the merged work.
function evidence(cwd, spec, tip, head) {
  if (!head || head !== git(cwd, 'rev-parse', 'HEAD') || git(cwd, 'status', '--porcelain', '--untracked-files=no') !== '') return null;
  return merged(cwd, tip, head) && git(cwd, 'merge-base', '--is-ancestor', head, integration(spec)) !== null ? head : null;
}

function record(cwd, file, number, id, ids, ok, head, note) {
  locked(file, data => {
    const wp = waypoint(data.specs[number], id);
    const live = JSON.parse(gh(cwd, ['issue', 'view', String(wp.number), '--repo', data.repo, '--json', 'body']));
    const body = tick(live.body, ids, ok);
    const tip = tips(cwd, data.specs[number])[id];
    const at = evidence(cwd, data.specs[number], tip, head);
    const next = wp.state === 'open' || (wp.state === 'closed' && !ok) ? 'progress' : wp.state;
    setState(cwd, data.repo, wp, next, { body: body === live.body ? undefined : body, comment: note });
    wp.criteria = criteria(body, wp.criteria);
    if (at) for (const name of ids) Object.assign(wp.criteria[name], { at, ok });
    settle(cwd, data.repo, wp, tip);
    console.log(`[issues] ${id} #${wp.number} ${wp.state} · ${ids.join(', ')} ${ok ? 'checked' : 'unchecked'}` +
      (at ? '' : ' · branch result only. Verify again on clean integration after the merge.'));
  });
}

function verify(cwd, file, spec, id, ids, argv) {
  if (!argv.length) fail(USAGE);
  const head = git(cwd, 'rev-parse', 'HEAD');
  const child = spawnSync(argv[0], argv.slice(1), { cwd, stdio: 'inherit' });
  // A command that never ran proves nothing in either direction.
  if (child.error || child.signal) fail('The check did not finish. Issue unchanged. ' + (child.error?.message ?? child.signal));
  process.exitCode = child.status;
  try { record(cwd, file, spec.number, id, ids, child.status === 0, head); } catch (error) {
    process.exitCode ||= 1;
    console.error(`[issues] The check ended with exit ${child.status}, but the issue was not updated. Run this command again. ${error.message}`);
  }
}

function mark(cwd, file, number, id, state, comment) {
  locked(file, data => {
    const spec = data.specs[number];
    const target = id === 'SPEC' ? spec : waypoint(spec, id);
    setState(cwd, data.repo, target, state, { comment: comment && comment + '\n\n' + HELD });
    target.accepting = false;
    console.log(`[issues] ${id} #${target.number} ${state}`);
  });
}

// --- Hooks ------------------------------------------------------------------

function config(client) {
  if (!['claude', 'codex'].includes(client)) fail(USAGE);
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
  const hooks = [{ type: 'command', command: [process.execPath, fileURLToPath(import.meta.url)].map(quote).join(' ') + ' event', timeout: 60 }];
  return { hooks: { PostToolUse: [{ matcher: '^(Bash|shell_command|exec_command)$', hooks }], Stop: [{ hooks }] } };
}

// Only the session that loaded a spec is tracked. Other sessions in the project stay untouched.
function event(input) {
  const { hook_event_name: type, session_id: session, cwd } = input;
  if (!session || !cwd || !['PostToolUse', 'Stop'].includes(type)) return {};
  const file = recordFile(cwd);
  if (!file || !fs.existsSync(file)) return {};
  const loaded = type === 'PostToolUse' && JSON.stringify(input.tool_input ?? '').match(/issues\.mjs\W+load\W+(\d+)/)?.[1];
  if (!loaded && !Object.values(readRecord(file).specs).some(s => s.session === session)) return {};
  const context = text => ({ hookSpecificOutput: { hookEventName: type, additionalContext: text } });
  return locked(file, data => {
    let note;
    if (loaded && data.specs[loaded]) {
      data.specs[loaded].session = session;
      note = 'Issue hooks active for #' + loaded + '.';
    }
    const found = [];
    for (const spec of Object.values(data.specs).filter(s => s.session === session)) {
      if (!git(cwd, 'rev-parse', '--verify', integration(spec))) continue;
      // After a failure, wait a minute instead of delaying every tool call.
      if (type === 'Stop' || !(Date.now() - spec.failedAt < 60000)) {
        try { sync(cwd, data.repo, spec); delete spec.failedAt; } catch (error) {
          spec.failedAt = Date.now();
          note = 'Issue labels were not updated. ' + error.message;
        }
      }
      if (type !== 'Stop') continue;
      const list = problems(cwd, spec, input.last_assistant_message ?? '');
      const seen = list.length ? hash(list.join('\n')) : undefined;
      if (seen && seen !== spec.reported) found.push(...list);
      else if (seen) note = 'Unresolved issue status for #' + spec.number + ': ' + list.join(' ');
      spec.reported = seen;
    }
    if (found.length) return { decision: 'block', reason: found.join('\n') };
    if (!note) return {};
    return type === 'Stop' ? { systemMessage: note } : context(note);
  });
}

// --- Entry ------------------------------------------------------------------

function main() {
  const argv = process.argv.slice(2);
  const split = argv.indexOf('--');
  const args = split < 0 ? argv : argv.slice(0, split);
  const command = split < 0 ? [] : argv.slice(split + 1);
  const option = name => {
    const at = args.indexOf(name);
    return at < 0 ? undefined : args.splice(at, 2)[1] || fail(name + ' needs a value.');
  };
  const cwd = process.cwd();
  const [action] = args;

  if (action === 'event') {
    try { return console.log(JSON.stringify(event(JSON.parse(fs.readFileSync(0, 'utf8'))))); } catch (error) {
      return console.log(JSON.stringify({ systemMessage: 'Issue hook failed. ' + error.message }));
    }
  }
  if (action === 'config') return console.log(JSON.stringify(config(args[1]), null, 2));
  if (action === 'labels') return labels(cwd, args.includes('--all'));

  const file = recordFile(cwd) ?? fail('Run this command inside a Git repository.');
  if (action === 'load') {
    const number = args[1]?.match(/^#?(\d+)$/)?.[1] ?? fail(USAGE);
    return load(cwd, file, number);
  }
  if (!['start', 'verify', 'check', 'hold'].includes(action)) fail(USAGE);
  const [wanted, note, reason] = ['--spec', '--note', '--reason'].map(option);
  const [, id, list] = args;
  const spec = find(cwd, readRecord(file), wanted?.replace('#', ''));
  if (id !== 'SPEC' || ['verify', 'check'].includes(action)) waypoint(spec, id);
  if (action === 'start') return mark(cwd, file, spec.number, id, id === 'SPEC' ? 'open' : 'progress');
  if (action === 'hold') return mark(cwd, file, spec.number, id, 'hold', reason ?? fail('hold needs --reason.'));
  const ids = select(spec.wps[id], list);
  if (action === 'verify') return verify(cwd, file, spec, id, ids, command);
  record(cwd, file, spec.number, id, ids, true, git(cwd, 'rev-parse', 'HEAD'), `수동 확인 ${ids.join(', ')}: ${note ?? fail('check needs --note.')}`);
}

try { main(); } catch (error) {
  console.error('[issues] ' + error.message);
  process.exitCode = 1;
}
