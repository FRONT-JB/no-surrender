import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { interview } from './hooks/interview.mjs';
import { compare as compareInputs } from './hooks/verify.mjs';

// A Git hook or tool can export GIT_DIR. The fixtures must never write to that repository.
for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];

const cli = fileURLToPath(new URL('hooks.mjs', import.meta.url));
const value = v => ({ value: v, source: 'user', status: 'confirmed' });

function fixture(t) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-')));
  const prior = process.env.HOME;
  const systemConfig = process.env.GIT_CONFIG_NOSYSTEM;
  process.env.GIT_CONFIG_NOSYSTEM = '1';
  const cwd = path.join(tmp, 'demo');
  const home = path.join(tmp, 'home');
  const drafts = path.join(home, '.no-surrender', 'drafts');
  fs.mkdirSync(cwd);
  fs.mkdirSync(home);
  process.env.HOME = home;
  t.after(() => {
    process.env.HOME = prior;
    if (systemConfig === undefined) delete process.env.GIT_CONFIG_NOSYSTEM;
    else process.env.GIT_CONFIG_NOSYSTEM = systemConfig;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const files = () => fs.existsSync(drafts) ? fs.readdirSync(drafts).filter(s => s.endsWith('.json')).map(s => path.join(drafts, s)) : [];
  const event = (type, args = {}, client = 'codex') => interview({
    hook_event_name: type, session_id: 's1', cwd, ...args,
  }, client);
  const submit = (prompt = 'continue', extra) => event('UserPromptSubmit', { prompt, ...extra });
  const start = (args, client) => event('SessionStart', { source: 'compact', ...args }, client);
  const launch = () => submit('$grill-back design').match(/ns:(\w+)\.1/)[1];
  const stop = (key, n, data, extra) => event('Stop', {
    last_assistant_message: 'ns:' + key + '.' + n + ' ' + (data === '=' ? '=' : JSON.stringify(data)), ...extra,
  });
  const cmd = (args, input, env, bin = process.execPath) => spawnSync(bin, args, {
    cwd, input, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', ...env },
  });
  return { cwd, home, files, event, submit, start, launch, stop, cmd };
}

test('D1–D4: corrections, exact constraints, pending challenges and no-op are distinct', t => {
  const { files, launch, stop, start, submit } = fixture(t);
  const key = launch();
  const challenge = { risk: 'Data loss', response: 'pending' };
  const choice = { ...value('A'), status: 'pending', kind: 'Negative', rejected: ['B', 'C'], challenge };
  const change = { topic: 'queue', limit: value('5회'), mode: choice, a: { ...value('첫 제약'), kind: 'Negative' },
    b: { ...value('두 번째 제약'), kind: 'Negative' },
    fees: { ...value('free'), condition: 'up to 5회', dependsOn: ['limit'], challenge: { risk: 'Loss', response: 'confirmed' } },
    reserved: { question: 'Reservation?', source: 'agent', status: 'open', condition: '5회 미만' },
    period: { question: 'Interval?', source: 'agent', status: 'open' } };
  stop(key, 1, change);
  const file = files()[0];
  const state = () => JSON.parse(fs.readFileSync(file));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(fs.statSync(path.dirname(file)).mode & 0o777, 0o700);
  assert.deepEqual(state().items.mode, choice);
  assert.equal(submit('3회로 정정'), undefined);
  assert.doesNotMatch(start(), /5회/);
  stop(key, 2, { limit: value('3회'), mode: { ...value('A'), status: 'assumed', challenge: { ...challenge, response: 'confirmed' } } });
  assert.match(start(), /3회/);
  assert.doesNotMatch(start(), /5회/);
  assert.equal(state().items.mode.challenge.response, 'confirmed');
  assert.equal(state().items.fees.status, 'open');
  assert.equal(state().items.fees.challenge, undefined);
  assert.equal(state().items.reserved.condition, 'UNKNOWN');
  submit();
  stop(key, 3, { limit: null, mode: { ...state().items.mode, condition: 'new scope' } });
  assert.equal(state().items.limit, undefined);
  assert.equal(state().items.mode.challenge, undefined);
  assert.deepEqual(state().items.b, change.b);
  assert.deepEqual(state().items.a, change.a);
  const before = fs.statSync(file);
  submit();
  stop(key, 4, '=');
  submit();
  stop(key, 5, { mode: state().items.mode });
  assert.equal(fs.statSync(file).ino, before.ino);
  assert.equal(state().revision, 3);
});

test('R1–R3: missing or late stops, different client/session/worktree, new topic and corrupt notes', t => {
  const { cwd, files, launch, submit, stop, start } = fixture(t);
  submit('/grill-back --no-file');
  assert.deepEqual(files(), []);
  const key = launch();
  stop(key, 1, { topic: 'one', limit: value('original') });
  const other = path.join(cwd, 'demo');
  fs.mkdirSync(other);
  for (const args of [{ session_id: 's2' }, { source: 'fork' }, { cwd: other }, { source: 'startup' }]) assert.equal(start(args), undefined);
  assert.equal(start({}, 'claude'), undefined);
  assert.match(start({ source: 'resume' }), /original/);
  submit('change', { turn_id: 'b' });
  stop(key, 2, { limit: value('stale-write-987') }, { turn_id: 'a' });
  assert.match(start(), /not restored/);
  submit('interrupted');
  stop(key, 2, { limit: value('stale-write-987') }, { turn_id: 'b' });
  assert.doesNotMatch(start(), /original|stale-write-987/);
  const second = launch();
  stop(second, 1, { topic: 'two', next: value('current') });
  assert.match(start(), /current/);
  assert.doesNotMatch(start(), /original/);
  const file = files().find(f => f.includes(second));
  fs.writeFileSync(file, '{');
  const result = fixtureEvent(cwd, 'SessionStart', { source: 'resume' });
  assert.match(result, /not restored/);
  assert.doesNotMatch(result, /original|current/);
});

function fixtureEvent(cwd, hook_event_name, extra) {
  const result = spawnSync(process.execPath, [cli, 'event', 'codex', '--recovery', '--reminder'], {
    cwd, input: JSON.stringify({ hook_event_name, cwd, session_id: 's1', ...extra }), encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  const out = JSON.parse(result.stdout);
  assert.ok(Object.keys(out).every(k => k === 'hookSpecificOutput'));
  return out.hookSpecificOutput?.additionalContext;
}

test('R3: whole records only, no raw prompt, secret, command execution or unsafe writes', t => {
  const { launch, submit, stop, start, files, cwd } = fixture(t);
  const key = launch();
  assert.throws(() => stop(key, 1, { topic: 'data', note: { ...value('A'), rejected: ['password=unsafe'] } }));
  const item = '한'.repeat(500);
  stop(key, 1, { topic: 'data', note: value('$(touch bad)'), long: value(item) });
  assert.match(start(), /1 omitted/);
  assert.doesNotMatch(start(), /한/);
  assert.ok(!fs.existsSync(path.join(cwd, 'bad')));
  const dir = path.dirname(files()[0]);
  fs.chmodSync(dir, 0o500);
  try {
    assert.match(fixtureEvent(cwd, 'SessionStart', { source: 'resume' }), /not restored/);
  } finally {
    fs.chmodSync(dir, 0o700);
  }
  submit('do not store prompt');
  const file = files()[0];
  assert.throws(() => stop(key, 2, { mode: value('password=unsafe') }));
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /password|do not store/);
  fs.unlinkSync(file);
  const target = path.join(cwd, 'safe');
  fs.writeFileSync(target, 'untouched');
  fs.symlinkSync(target, file);
  assert.throws(() => stop(key, 2, { mode: value('overwrite') }));
  assert.equal(fs.readFileSync(target, 'utf8'), 'untouched');
});

test('R4: only a matching saved, checked handoff or seven days of inactivity retires a draft', t => {
  const { home, cwd, launch, submit, stop, start, files, event } = fixture(t);
  const first = launch();
  stop(first, 1, { topic: 'a', keep: value('keep') });
  const manual = path.join(home, '.no-surrender', 'interviews', 'manual.md');
  fs.mkdirSync(path.dirname(manual));
  fs.writeFileSync(manual, 'manual');
  const key = launch();
  const problem = 'Paid accounts may lose queued events.';
  const outcome = 'Paid accounts keep their queued events.';
  stop(key, 1, { topic: 'b', risk: value(problem), invariant: value(outcome),
    limit: { ...value('7 days'), kind: 'Numeric / Bounds', condition: 'free tier' },
    free: { ...value('Expire queued events'), condition: 'free tier' },
    pro: { ...value('Retain queued events'), condition: 'pro tier' } });
  // An offline gh serves the published issue.
  const issue = path.join(home, 'issue.json');
  const bin = path.join(home, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), `#!/usr/bin/env node
    if (process.argv.slice(2, 5).join(' ') !== 'issue view 7') process.exit(1);
    process.stdout.write(require('node:fs').readFileSync(${JSON.stringify(issue)}));`, { mode: 0o700 });
  const searchPath = process.env.PATH;
  process.env.PATH = bin + path.delimiter + searchPath;
  t.after(() => { process.env.PATH = searchPath; });
  const publish = (body, extra) => fs.writeFileSync(issue,
    JSON.stringify({ body, state: 'OPEN', updatedAt: new Date().toISOString(), ...extra }));
  const report = ['## flight-plan · b · SAVED', 'Source — grill-back', 'Spec — #7 https://github.com/o/r/issues/7',
    'Coverage — 1 constraint, 2 matrix rows, S-1 at GET /queue',
    'Loss check — missing 0, blurred 0, reworded 0, invented 0',
    'Affected work — NONE', 'Next — /waypoints #7'].join('\n');
  const body = [
    '# B', '- Slug — b', '- Source — grill-back', '- Repo context — None', '## 1. Intent', '- Problem — ' + problem,
    '- Expected outcome — ' + outcome, '- Success criteria — Free accounts expire events at the agreed limit.',
    '## 2. Decisions', '| Decision | Rationale | Applicable conditions | Source |', '| --- | --- | --- | --- |',
    '| Expire queued events | Limit storage | free tier | User |',
    '| Retain queued events | Allow delayed processing | pro tier | User |',
    '## 3. Hard Constraints', '- HC-1 · Numeric / Bounds: 7 days', '## 4. Boundaries', '- Never — publish',
    '## 5. Verification', '| ID | Seam | Method | Evidence | Retention |', '| --- | --- | --- | --- | --- |',
    '| S-1 | GET /queue | Integration | Check against limits | Permanent |', '## 6. Acceptance Matrix',
    '| ID | Requirement | Preconditions | Expected outcome | Verification |', '| --- | --- | --- | --- | --- |',
    '| HC-1 | Free retention | free tier | Expire at 7 days | S-1 |',
    '| R-1 | Paid retention | pro tier | Retain queued events | S-1 |',
  ].join('\n');
  let seq = 1;
  const attempt = (content, status = report, extra) => {
    const hint = submit('/flight-plan');
    seq++;
    assert.ok(hint.includes(key + '.' + seq));
    if (content) publish(content, extra);
    const receipt = n => status + '\nns:' + key + '.' + n + ' {"handoff":"b"}';
    event('Stop', { last_assistant_message: receipt(seq - 1) });
    assert.equal(files().length, 2);
    return event('Stop', { last_assistant_message: receipt(seq) });
  };
  for (const wrong of [null, body.replaceAll('7 days', '17 days'), body.replace('Expire at 7', 'Expire at 17'),
    body.replace('free tier | User', 'pro tier | User').replace('processing | pro tier', 'processing | free tier'),
    body.slice(0, body.indexOf('| R-1')), body.replace('7 days', '14 days')]) {
    assert.match(attempt(wrong), /retained/);
    assert.equal(files().length, 2);
  }
  // An exception can be handed to the user, but the hook cannot verify acceptance.
  const withException = body.replace('Expire at 7 days | S-1', 'Expire at 7 days | Not testable: external premise');
  assert.match(attempt(withException), /retained/);
  assert.equal(files().length, 2);
  for (const state of ['REVIEW', 'BLOCKED']) assert.match(attempt(body, report.replace('SAVED', state)), /retained/);
  assert.match(attempt(body, report.replace('missing 0', 'UNKNOWN')), /retained/);
  for (const extra of [{ state: 'CLOSED' }, { updatedAt: '2020-01-01T00:00:00Z' }]) assert.match(attempt(body, report, extra), /retained/);
  assert.match(attempt(body.replace('Numeric / Bounds', 'Negative')), /retained/);
  assert.match(attempt(body.replace('Numeric / Bounds', '수치와 한도')), /retained/);
  // Headings follow the user's language. Categories, values and IDs do not change.
  const korean = body.replace('1. Intent', '1. 의도').replace('3. Hard Constraints', '3. 지켜야 할 제약')
    .replace('- Source —', '- 출처 —');
  assert.equal(attempt(korean.replaceAll('\n', '\r\n')), undefined);
  assert.equal(files().length, 1);
  assert.ok(files()[0].includes(first));
  fs.utimesSync(files()[0], 1, 1);
  start();
  assert.equal(files().length, 0);
  assert.equal(fs.readFileSync(manual, 'utf8'), 'manual');
});

test('Pending is not consent. A late correction invalidates a handoff and refreshes retention.', t => {
  const { files, launch, stop, submit, start } = fixture(t);
  const key = launch();
  const item = { ...value('A'), status: 'pending', challenge: { risk: 'Loss', response: 'pending' } };
  stop(key, 1, { topic: 'refund', choice: item, count: value('4') });
  const dir = path.dirname(files()[0]);
  const guard = fs.readdirSync(dir).find(s => s.endsWith('.turn'));
  fs.utimesSync(path.join(dir, guard), 1, 1);
  submit('unsure');
  stop(key, 2, { choice: { ...value('A'), status: 'tentative' } });
  submit('/flight-plan');
  stop(key, 3, '=');
  submit('correct the limit');
  stop(key, 4, { count: { ...value('2'), rejected: '4 superseded' } });
  stop(key, 3, { handoff: 'refund' });
  assert.match(start(), /"value":"2"/);
  assert.doesNotMatch(start(), /superseded|response":"confirmed/);
  assert.deepEqual(JSON.parse(fs.readFileSync(files()[0])).items.choice, item);
});

test('V1–V2: git inputs, repeated edits, reversion, notifications, command and environment', t => {
  const { cwd, cmd } = fixture(t);
  const git = (...args) => {
    const result = cmd(['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=Test', '-c', 'user.email=a@example.org', ...args], '', {}, 'git');
    assert.equal(result.status, 0, result.stderr);
  };
  const save = (name, data) => fs.writeFileSync(path.join(cwd, name), data);
  const check = [process.execPath, '-e', 'process.stdout.write("checked")'];
  const invoke = (mode, argv = check, env) => cmd([cli, mode, '--', ...argv], '', env);
  const post = () => fixtureEvent(cwd, 'PostToolUse', { tool_name: 'Bash' });
  const compare = (argv = check, env) => env ? invoke('compare', argv, env).stdout : compareInputs(cwd, argv);
  git('init', '-q');
  save('tracked', 'first');
  git('add', 'tracked');
  git('commit', '-qm', 'start');
  assert.match(compare(), /^UNKNOWN/);
  assert.equal(post(), undefined);
  save('tracked', 'second');
  git('add', 'tracked');
  save('tracked', 'third');
  save('new file', 'one');
  git('update-index', '--assume-unchanged', 'tracked');
  const run = invoke('run');
  assert.equal(run.stdout, 'checked');
  assert.match(compare(), /^MATCH/);
  assert.equal(post(), undefined);
  save('tracked', 'fourth');
  assert.match(post(), /CHANGED.*tracked/);
  assert.equal(post(), undefined);
  assert.match(compare(), /CHANGED.*tracked/);
  save('tracked', 'third');
  assert.match(compare(), /^MATCH/);
  git('update-index', '--no-assume-unchanged', 'tracked');
  // Start a separate baseline for the staged-only case.
  assert.equal(invoke('run').status, 0);
  save('tracked', 'fifth');
  git('add', 'tracked');
  save('tracked', 'third');
  assert.match(compare(), /CHANGED.*index/);
  save('tracked', 'second');
  git('add', 'tracked');
  save('tracked', 'third');
  save('new file', 'two');
  assert.match(compare(), /CHANGED.*new file/);
  save('new file', 'one');
  fs.renameSync(path.join(cwd, 'tracked'), path.join(cwd, 'renamed'));
  assert.match(compare(), /CHANGED.*renamed.*tracked|CHANGED.*tracked.*renamed/);
  fs.renameSync(path.join(cwd, 'renamed'), path.join(cwd, 'tracked'));
  fs.unlinkSync(path.join(cwd, 'new file'));
  assert.match(compare(), /CHANGED.*new file/);
  save('new file', 'one');
  assert.match(compare(), /^MATCH/);
  assert.match(compare([process.execPath, '-e', 'throw Error()']), /CHANGED.*command/);
  assert.match(compare(check, { NS_REGION: 'other' }), /CHANGED.*environment/);
  const mutate = [process.execPath, '-e', 'require("fs").writeFileSync("generated","a")'];
  assert.match(invoke('run', mutate).stderr, /changed during/);
  assert.match(compare(mutate), /^UNKNOWN/);
  assert.equal(invoke('run', [process.execPath, '-e', 'process.exit(9)']).status, 9);
  assert.match(compare(), /^UNKNOWN/);
});

test('Both clients: explicit config only, no blocked events or on-by-default skills', t => {
  const { cwd, cmd, home } = fixture(t);
  for (const client of ['claude', 'codex']) {
    const settings = flags => JSON.parse(cmd([cli, 'config', client, flags]).stdout).hooks;
    const recovery = settings('--recovery');
    assert.deepEqual(Object.keys(recovery), ['UserPromptSubmit', 'SessionStart', 'Stop']);
    assert.deepEqual(Object.keys(settings('--reminder')), ['UserPromptSubmit', 'PostToolUse']);
    const command = recovery.UserPromptSubmit[0].hooks[0].command;
    const event = prompt => JSON.parse(cmd(['-c', command], JSON.stringify({
      cwd, hook_event_name: 'UserPromptSubmit', session_id: client, prompt,
    }), {}, '/bin/sh').stdout);
    assert.deepEqual(event('ordinary question'), {});
    assert.deepEqual(event('/compass'), {});
    assert.deepEqual(event('$grill-back --no-file'), {});
    assert.match(event('/grill-back').hookSpecificOutput.additionalContext, /ns:\w+\.1/);
    assert.equal(cmd([cli, 'event', client, '--recovery'], '{').stdout.trim(), '{}');
  }
  assert.ok(!fs.existsSync(path.join(home, '.claude')));
  assert.ok(!fs.existsSync(path.join(home, '.codex')));
  const skills = fileURLToPath(new URL('../skills/', import.meta.url));
  for (const name of fs.readdirSync(skills).filter(name => !name.startsWith('.'))) {
    assert.match(fs.readFileSync(path.join(skills, name, 'SKILL.md'), 'utf8'), /^disable-model-invocation: true$/m);
    assert.match(fs.readFileSync(path.join(skills, name, 'agents/openai.yaml'), 'utf8'), /^  allow_implicit_invocation: false$/m);
  }
});
