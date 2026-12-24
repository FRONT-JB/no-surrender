#!/usr/bin/env node
// Keep GitHub issue status in step with verified work. Git and test exit codes are the evidence.
// The local record in ~/.no-surrender/issues lets the hooks find omissions without a network call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const PROGRESS = '🚧 진행 중';
const HOLD = '🙋 확인 필요';
const LABELS = [
  [PROGRESS, 'fbca04', '구현 또는 검증 중인 작업'],
  [HOLD, 'd93f0b', '사용자의 결정이나 확인을 기다리는 작업'],
];
// "hold" waits for an answer. "acceptance" waits for the user to tick a row that no test can cover.
const LABEL = { progress: PROGRESS, hold: HOLD, acceptance: HOLD };
const RETRIES = 2;
const USAGE = `Usage: node issues.mjs <command>
  labels                                 check gh access and create missing labels
  config                                 print the hook settings
  load <spec-issue> [--changed]          read the spec and its waypoints, start tracking
  replies <WP-NN|SPEC>                   show the last question and the answers to it
  start <WP-NN|SPEC>                     mark work as in progress
  retry <WP-NN>                          start a corrective attempt and count it
  verify <WP-NN> <ID,ID> -- <command>    run a check, then update those checkboxes
  check <WP-NN> <ID,ID> --note <text>    record approved manual evidence
  hold <WP-NN|SPEC> --reason <text>      mark work as waiting for the user
Add --spec <number> before "--" if several specs are loaded.`;

// Every comment from this script ends with a mark: hold, acceptance or note.
// They share the user's account, so the author alone cannot tell them apart from an answer.
const MARK = /\s*<!-- no-surrender:(\w+) -->\s*$/;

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

// Evidence belongs to the wording it was collected for. A reworded row starts again.
function criteria(body, old = {}) {
  const rows = {};
  const changed = [];
  for (const [, , mark, , id, rest] of body.matchAll(box)) {
    if (rows[id]) fail('Duplicate checkbox ' + id + '. Use one checkbox per ID, for example ' + id + 'a and ' + id + 'b.');
    const text = hash(rest.trim());
    const before = old[id];
    const same = !before || before.text === text;
    if (!same) changed.push(id);
    rows[id] = { at: same && before?.at || null, ok: Boolean(same && before?.ok), text, checked: same && mark !== ' ', exempt: exempt.test(rest) };
  }
  return { rows, changed, body: tick(body, changed, false) };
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

const evaluated = (cwd, item, tip) => merged(cwd, tip, item.at);
const testable = wp => Object.entries(wp.criteria).filter(([, item]) => !item.exempt);

// --- Issue updates ----------------------------------------------------------

function setState(cwd, repo, target, state, { body, comment, kind = 'note' } = {}) {
  const at = [String(target.number), '--repo', repo];
  if (comment) gh(cwd, ['issue', 'comment', ...at, '--body-file', '-'], `${comment}\n\n<!-- no-surrender:${kind} -->`);
  if (target.state === 'closed' && state !== 'closed') gh(cwd, ['issue', 'reopen', ...at]);
  const [from, to] = [LABEL[target.state], LABEL[state]];
  const changes = [];
  if (to && to !== from) changes.push('--add-label', to);
  if (from && to !== from) changes.push('--remove-label', from);
  if (body !== undefined) changes.push('--body-file', '-');
  if (changes.length) gh(cwd, ['issue', 'edit', ...at, ...changes], body);
  if (state === 'closed' && target.state !== 'closed') gh(cwd, ['issue', 'close', ...at, '--reason', 'completed']);
  target.state = state;
}

// Close finished work. Leave rows that only the user can accept for the user.
// Passing checks never answer an open question, so a hold stays until "start".
function settle(cwd, repo, wp, tip, body) {
  if (['closed', 'hold'].includes(wp.state) || !tip || !testable(wp).every(([, i]) => i.checked && i.ok && evaluated(cwd, i, tip))) return;
  const waiting = Object.entries(wp.criteria).filter(([, i]) => i.exempt && !i.checked).map(([id]) => id).join(', ');
  if (!waiting) {
    setState(cwd, repo, wp, 'closed');
    wp.closedTip = tip;
  } else if (wp.state !== 'acceptance') {
    // The issue is the only sign of the user's language here.
    setState(cwd, repo, wp, 'acceptance', { kind: 'acceptance', comment: /[가-힣]/.test(body)
      ? `테스트할 수 없어 사용자의 확인이 필요한 항목입니다: ${waiting}\n\n확인한 뒤 본문의 체크박스를 직접 체크해 주세요.`
      : `Only you can confirm these rows, because no test can cover them: ${waiting}\n\nTick their checkboxes in the issue once you accept them.` });
  }
}

// Waypoints whose branch shows work that the issue does not. A manually closed issue stays closed.
function behind(cwd, spec) {
  if (!git(cwd, 'rev-parse', '--verify', integration(spec))) return [];
  const branches = tips(cwd, spec);
  return Object.entries(spec.wps).filter(([id, wp]) => branches[id] &&
    (wp.state === 'open' || (wp.state === 'closed' && wp.closedTip && wp.closedTip !== branches[id]))).map(([, wp]) => wp);
}

function problems(cwd, spec, report) {
  const head = git(cwd, 'rev-parse', integration(spec));
  if (!head) return [];
  const branches = tips(cwd, spec);
  const wps = Object.entries(spec.wps);
  const list = [];
  for (const [id, wp] of wps) {
    if (['closed', 'hold'].includes(wp.state) || !merged(cwd, branches[id], head)) continue;
    const missing = testable(wp).filter(([, i]) => !evaluated(cwd, i, branches[id])).map(([name]) => name);
    if (missing.length) {
      list.push(`${id} (#${wp.number}) is merged, but ${missing.join(', ')} ${missing.length > 1 ? 'have' : 'has'} no check on the merged result. ` +
        'Run issues.mjs verify on integration, or report why the evidence is missing.');
    }
  }
  const verdict = report.match(new RegExp('^## autopilot · ' + spec.slug + ' · (LANDED|HOLD)\\b', 'm'))?.[1];
  if (verdict === 'HOLD' && spec.state !== 'hold' && !wps.some(([, wp]) => wp.state === 'hold')) {
    list.push('The report says HOLD, but no issue shows it. Run issues.mjs hold for each blocked WP. Use hold SPEC if no WP is responsible.');
  }
  const open = wps.filter(([, wp]) => !['closed', 'acceptance'].includes(wp.state)).map(([id, wp]) => id + (wp.state === 'hold' ? ' (on hold)' : ''));
  if (verdict === 'LANDED' && open.length) list.push('The report says LANDED, but these issues are unfinished: ' + open.join(', ') + '.');
  if (verdict === 'LANDED' && spec.state === 'hold') list.push('The report says LANDED, but the spec issue is still on hold. Run issues.mjs start SPEC once its question is settled.');
  return list;
}

// --- Commands ---------------------------------------------------------------

function ensureLabels(cwd, repo) {
  const existing = new Set(JSON.parse(gh(cwd, ['label', 'list', '--repo', repo, '--limit', '1000', '--json', 'name'])).map(l => l.name));
  return LABELS.map(([name, color, description]) => {
    if (existing.has(name)) return 'EXISTS   ' + name;
    try {
      gh(cwd, ['label', 'create', name, '--repo', repo, '--color', color, '--description', description]);
      return 'CREATED  ' + name;
    } catch (error) { return 'FAILED   ' + name + ' — ' + error.message; }
  });
}

function labels(cwd) {
  const help = gh(cwd, ['issue', 'create', '--help']);
  if (!['--parent', '--blocked-by'].every(flag => help.includes(flag))) fail('This gh version cannot create sub-issues with dependencies. Update gh.');
  const info = JSON.parse(gh(cwd, ['repo', 'view', '--json', 'nameWithOwner,visibility,hasIssuesEnabled']));
  console.log('Account    ' + gh(cwd, ['api', 'user', '--jq', '.login']).trim());
  console.log('Repository ' + info.nameWithOwner + ' (' + info.visibility + ')');
  if (!info.hasIssuesEnabled) fail('Issues are disabled for this repository.');
  const result = ensureLabels(cwd, info.nameWithOwner);
  console.log(result.join('\n'));
  if (result.some(line => line.startsWith('FAILED'))) process.exitCode = 1;
}

const kind = comment => comment.body.match(MARK)?.[1];
const isQuestion = comment => ['hold', 'acceptance'].includes(kind(comment));

// Show what was asked and what was answered since, so that a resumed run does not ask again.
function thread(comments) {
  const asked = comments.findLastIndex(isQuestion);
  return [
    'Held — ' + (asked < 0 ? 'reason not recorded' : comments[asked].body.replace(MARK, '')),
    ...comments.slice(asked + 1).filter(c => !kind(c)).map(c =>
      (c.viewerDidAuthor ? 'Reply from the user (' : 'Comment from (') + (c.author?.login ?? 'deleted account') + ') — ' + c.body.trim()),
  ].join('\n');
}

// One request for the spec, its waypoints, their dependencies and comments.
const PLAN = `query($owner: String!, $name: String!, $number: Int!, $progress: String!, $hold: String!) {
  repository(owner: $owner, name: $name) {
    nameWithOwner
    progress: label(name: $progress) { name }
    hold: label(name: $hold) { name }
    issue(number: $number) { ...item subIssues(first: 100) { nodes { ...item blockedBy(first: 50) { nodes { number state } } } } }
  }
}
fragment item on Issue {
  number title body state
  labels(first: 50) { nodes { name } }
  comments(last: 100) { nodes { body viewerDidAuthor author { login } } }
}`;

function stateOf(issue) {
  if (issue.state === 'CLOSED') return 'closed';
  const names = issue.labels.nodes.map(l => l.name);
  if (names.includes(HOLD)) return kind(issue.comments.nodes.findLast(isQuestion) ?? { body: '' }) ?? 'hold';
  return names.includes(PROGRESS) ? 'progress' : 'open';
}

function checkOrder(wps) {
  const clear = new Set();
  for (let size = -1; size !== clear.size;) {
    size = clear.size;
    for (const [id, wp] of Object.entries(wps)) if (wp.blockedBy.every(b => clear.has(b) || !wps[b])) clear.add(id);
  }
  const stuck = Object.keys(wps).filter(id => !clear.has(id));
  if (stuck.length) fail('Dependency cycle: ' + stuck.join(', ') + '.');
}

// Read inside the lock. A check that finishes during the request must not be overwritten with older data.
function load(cwd, file, number, changedOnly) {
  locked(file, record => {
    const reply = gh(cwd, ['api', 'graphql', '-F', 'owner={owner}', '-F', 'name={repo}', '-F', 'number=' + number,
      '-f', 'progress=' + PROGRESS, '-f', 'hold=' + HOLD, '-f', 'query=' + PLAN]);
    const { nameWithOwner: repo, issue, progress, hold } = JSON.parse(reply).data.repository;
    const slug = issue.body.match(/^- Slug — ([a-z0-9]+(?:-[a-z0-9]+)*)\s*$/m)?.[1] ?? fail('#' + number + ' has no "- Slug — <slug>" line. Is it a spec issue?');
    const failed = progress && hold ? [] : ensureLabels(cwd, repo).filter(line => line.startsWith('FAILED'));
    if (failed.length) fail(failed.join('\n'));

    const old = record.specs[number];
    const started = git(cwd, 'rev-parse', '--verify', integration({ slug }));
    const spec = {
      number: Number(number), slug, state: stateOf(issue), bodyHash: hash(issue.body), wps: {},
      session: old?.session, claim: 'ns-' + randomBytes(8).toString('hex'),
      // Until the integration branch exists, the current commit is where the run will start.
      base: started ? old?.base : git(cwd, 'rev-parse', '--verify', 'HEAD'),
    };
    // The hook finds this session by the token. Keep it first, because clients cut long output.
    const out = ['Tracking token ' + spec.claim];
    const show = (title, text, before, now, again = []) => {
      const same = before?.bodyHash === now.bodyHash;
      out.push(title + (before && !same ? ' · CHANGED since the last load' : '') + (again.length ? ' · verify again: ' + again.join(', ') : ''),
        same && changedOnly ? 'unchanged' : text);
    };
    show(`# Spec #${number} · ${slug}`, issue.body, old, spec);
    if (spec.state === 'hold') out.push(thread(issue.comments.nodes));

    const children = issue.subIssues.nodes;
    const ids = {};
    for (const child of children) {
      const id = child.title.match(/^WP-\d+/)?.[0] ??
        fail(`#${child.number} "${child.title}" does not start with "WP-NN". Rename it, or remove it from spec #${number}.`);
      if (Object.values(ids).includes(id)) fail('Duplicate ' + id + ' under #' + number + '.');
      ids[child.number] = id;
    }
    if (!children.length) fail('#' + number + ' has no WP sub-issues. Run waypoints first.');
    const updates = [];
    for (const child of children) {
      const id = ids[child.number];
      const before = old?.wps[id];
      const { rows, changed, body } = criteria(child.body, before?.criteria);
      if (!Object.keys(rows).length) fail(id + ' (#' + child.number + ') has no checkbox with an HC or R ID.');
      const wp = {
        number: child.number, state: stateOf(child), bodyHash: hash(tick(body, Object.keys(rows), false)), criteria: rows, closedTip: before?.closedTip,
        attempts: started && before?.attempts || 0,
        blockedBy: child.blockedBy.nodes.map(b => ids[b.number] ?? `#${b.number} (${b.state.toLowerCase()})`),
      };
      spec.wps[id] = wp;
      // Finished work is not finished for a row that was reworded or added.
      const again = before ? Object.keys(rows).filter(name => changed.includes(name) || !before.criteria[name]) : [];
      const reopen = again.length && (wp.state === 'acceptance' || (wp.state === 'closed' && wp.closedTip));
      if (changed.length || reopen) updates.push([wp, reopen ? 'progress' : wp.state, body === child.body ? undefined : body]);
      show(`# ${child.title} · #${child.number}`, body, before, wp, again);
      if (LABEL[wp.state] === HOLD) out.push(thread(child.comments.nodes));
    }
    checkOrder(spec.wps);

    // Record the new wording only after GitHub shows it. Otherwise a failed update would hide the change.
    for (const [wp, state, body] of updates) setState(cwd, repo, wp, state, { body });
    record.repo = repo;
    record.specs[number] = spec;
    const branches = tips(cwd, spec);
    for (const child of children) settle(cwd, repo, spec.wps[ids[child.number]], branches[ids[child.number]], child.body);
    console.log(out.join('\n\n') + '\n\n# Status\nBase — ' + (spec.base ?? 'UNKNOWN') + '\n' + status(spec));
  });
}

const status = spec => Object.entries(spec.wps).map(([id, wp]) => [
  `${id} #${wp.number} ${wp.state}`,
  ...(wp.blockedBy.length ? ['blocked by ' + wp.blockedBy.join(', ')] : []),
  `attempts ${wp.attempts}/${RETRIES}`,
  Object.entries(wp.criteria).map(([name, i]) => (i.checked ? '[x] ' : '[ ] ') + name).join(' '),
].join(' · ')).join('\n');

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
    const { rows, changed, body: current } = criteria(live.body, wp.criteria);
    const body = tick(current, ids, ok);
    const tip = tips(cwd, data.specs[number])[id];
    const at = evidence(cwd, data.specs[number], tip, head);
    const next = wp.state === 'open' || ((!ok || changed.length) && ['closed', 'acceptance'].includes(wp.state)) ? 'progress' : wp.state;
    setState(cwd, data.repo, wp, next, { body: body === live.body ? undefined : body, comment: note });
    wp.criteria = rows;
    for (const name of ids) Object.assign(rows[name], { checked: ok }, at && { at, ok });
    settle(cwd, data.repo, wp, tip, body);
    console.log(`[issues] ${id} #${wp.number} ${wp.state} · ${ids.join(', ')} ${ok ? 'checked' : 'unchecked'}` +
      (at ? '' : ' · branch result only. Verify again on clean integration after the merge.'));
  });
}

function verify(cwd, file, spec, id, ids, argv) {
  if (!argv.length) fail(USAGE);
  const head = git(cwd, 'rev-parse', 'HEAD');
  const child = spawnSync(argv[0], argv.slice(1), { cwd, stdio: 'inherit' });
  // A command that never ran proves nothing in either direction. Shells and wrappers report that as 126 or 127.
  if (child.error || child.signal || [126, 127].includes(child.status)) {
    fail('The check did not run to the end. Issue unchanged. ' + (child.error?.message ?? child.signal ?? 'exit ' + child.status));
  }
  process.exitCode = child.status;
  try { record(cwd, file, spec.number, id, ids, child.status === 0, head); } catch (error) {
    process.exitCode ||= 1;
    console.error(`[issues] The check ended with exit ${child.status}, but the issue was not updated. Run this command again. ${error.message}`);
  }
}

const target = (spec, id) => id === 'SPEC' ? spec : waypoint(spec, id);

function mark(cwd, file, number, id, state, reason) {
  locked(file, data => {
    const item = target(data.specs[number], id);
    setState(cwd, data.repo, item, state, { comment: reason, kind: 'hold' });
    console.log(`[issues] ${id} #${item.number} ${state}`);
  });
}

function retry(cwd, file, number, id, approval) {
  locked(file, data => {
    const wp = waypoint(data.specs[number], id);
    if (wp.attempts >= RETRIES && !approval) {
      fail(`${id} has used ${wp.attempts}/${RETRIES} corrective attempts. Put it on hold. If the user authorizes another one, run retry ${id} --note "<their words>".`);
    }
    setState(cwd, data.repo, wp, 'progress', { comment: approval });
    wp.attempts++;
    console.log(`[issues] ${id} #${wp.number} progress · attempts ${wp.attempts}/${RETRIES}`);
  });
}

function replies(cwd, file, spec, id) {
  const { comments } = JSON.parse(gh(cwd, ['issue', 'view', String(target(spec, id).number), '--repo', readRecord(file).repo, '--json', 'comments']));
  console.log(thread(comments));
}

// --- Hooks ------------------------------------------------------------------

function config() {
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
  // Look before taking the lock. Most commands change nothing and must not wait for a running update.
  const output = type === 'PostToolUse' ? JSON.stringify(input.tool_response ?? '') : '';
  const claimed = spec => Boolean(spec.claim) && output.includes(spec.claim);
  // After a failure, wait a minute instead of delaying every tool call.
  const due = spec => spec.session === session && (type === 'Stop' || (!(Date.now() - spec.failedAt < 60000) && behind(cwd, spec).length > 0));
  if (!Object.values(readRecord(file).specs).some(s => claimed(s) || due(s))) return {};
  return locked(file, data => {
    const notes = [];
    const found = [];
    for (const spec of Object.values(data.specs)) {
      if (claimed(spec)) {
        spec.session = session;
        delete spec.claim;
        notes.push('Issue hooks active for #' + spec.number + '.');
      }
      if (!due(spec)) continue;
      try {
        for (const wp of behind(cwd, spec)) setState(cwd, data.repo, wp, 'progress');
        delete spec.failedAt;
      } catch (error) {
        spec.failedAt = Date.now();
        notes.push('Issue labels were not updated. ' + error.message);
      }
      if (type !== 'Stop') continue;
      const list = problems(cwd, spec, input.last_assistant_message ?? '');
      const seen = list.length ? hash(list.join('\n')) : undefined;
      if (seen && seen !== spec.reported) found.push(...list);
      else if (seen) notes.push('Unresolved issue status for #' + spec.number + ': ' + list.join(' '));
      spec.reported = seen;
    }
    if (found.length) return { decision: 'block', reason: found.join('\n') };
    if (!notes.length) return {};
    return type === 'Stop' ? { systemMessage: notes.join(' ') } : { hookSpecificOutput: { hookEventName: type, additionalContext: notes.join(' ') } };
  });
}

// --- Entry ------------------------------------------------------------------

function main() {
  const argv = process.argv.slice(2);
  const split = argv.indexOf('--');
  const command = split < 0 ? [] : argv.slice(split + 1);
  const { values, positionals: [action, id, list] } = parseArgs({
    args: split < 0 ? argv : argv.slice(0, split), allowPositionals: true,
    options: { spec: { type: 'string' }, note: { type: 'string' }, reason: { type: 'string' }, changed: { type: 'boolean' } },
  });
  const cwd = process.cwd();

  if (action === 'event') {
    try { return console.log(JSON.stringify(event(JSON.parse(fs.readFileSync(0, 'utf8'))))); } catch (error) {
      return console.log(JSON.stringify({ systemMessage: 'Issue hook failed. ' + error.message }));
    }
  }
  if (action === 'config') return console.log(JSON.stringify(config(), null, 2));
  if (action === 'labels') return labels(cwd);

  const file = recordFile(cwd) ?? fail('Run this command inside a Git repository.');
  if (action === 'load') return load(cwd, file, id?.match(/^#?(\d+)$/)?.[1] ?? fail(USAGE), values.changed);
  if (!['replies', 'start', 'retry', 'verify', 'check', 'hold'].includes(action)) fail(USAGE);
  const spec = find(cwd, readRecord(file), values.spec?.replace('#', ''));
  if (action === 'replies') return replies(cwd, file, spec, id);
  if (action === 'start') return mark(cwd, file, spec.number, id, id === 'SPEC' ? 'open' : 'progress');
  if (action === 'retry') return retry(cwd, file, spec.number, id, values.note);
  if (action === 'hold') return mark(cwd, file, spec.number, id, 'hold', values.reason || fail('hold needs --reason.'));
  const ids = select(waypoint(spec, id), list);
  if (action === 'verify') return verify(cwd, file, spec, id, ids, command);
  record(cwd, file, spec.number, id, ids, true, git(cwd, 'rev-parse', 'HEAD'), `${ids.join(', ')} — ${values.note || fail('check needs --note.')}`);
}

try { main(); } catch (error) {
  console.error('[issues] ' + error.message);
  process.exitCode = 1;
}
