import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/autopilot/scripts/issues.mjs', import.meta.url));
const PROGRESS = '🚧 진행 중';
const HOLD = '🙋 확인 필요';

// A Git hook or tool can export GIT_DIR. The fixtures must never write to that repository.
for (const key of Object.keys(process.env)) if (key.startsWith('GIT_')) delete process.env[key];

// An offline gh. It keeps issues in one JSON file and logs every call.
const fakeGh = `#!/usr/bin/env node
const fs = require('node:fs');
const db = JSON.parse(fs.readFileSync(process.env.FAKE_GH));
const a = process.argv.slice(2);
const save = () => fs.writeFileSync(process.env.FAKE_GH, JSON.stringify(db));
const all = name => a.flatMap((x, i) => x === name ? [a[i + 1]] : []);
db.log.push(a.join(' '));
save();
if (db.down) { console.error('offline'); process.exit(1); }
const issue = db.issues[a[2]];
const talk = i => i.comments.map(c => ({ ...c, viewerDidAuthor: c.author.login === 'tester' }));
const view = i => ({ ...i, state: i.state.toUpperCase(), comments: talk(i) });
const node = n => {
  const i = db.issues[n];
  return { number: Number(n), title: i.title, body: i.body, state: i.state.toUpperCase(), labels: { nodes: i.labels.map(name => ({ name })) },
    comments: { nodes: talk(i) }, blockedBy: { nodes: (i.blockedBy ?? []).map(number => ({ number, state: db.issues[number]?.state.toUpperCase() ?? 'OPEN' })) } };
};
const key = a.slice(0, 2).join(' ');
if (a.includes('--help')) console.log(db.old ? '--parent number' : '--parent number --blocked-by numbers');
else if (key === 'repo view') console.log(JSON.stringify({ nameWithOwner: 'o/r', visibility: 'PRIVATE', hasIssuesEnabled: true }));
else if (key === 'api user') console.log('tester');
else if (key === 'api graphql') {
  const label = name => db.labels.includes(name) ? { name } : null;
  const number = all('-F').find(x => x.startsWith('number=')).slice(7);
  console.log(JSON.stringify({ data: { repository: { nameWithOwner: 'o/r', progress: label('🚧 진행 중'), hold: label('🙋 확인 필요'),
    issue: { ...node(number), subIssues: { nodes: db.children.map(node) } } } } }));
  // Hold the reply back, so that a test can change the issue in the meantime.
  if (db.slow) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, db.slow);
}
else if (key === 'label list') console.log(JSON.stringify(db.labels.map(name => ({ name }))));
else if (key === 'label create') { if (db.denied) { console.error('HTTP 403'); process.exit(1); } db.labels.push(a[2]); }
else if (key === 'issue view') console.log(JSON.stringify(view(issue)));
else if (key === 'issue comment') issue.comments.push({ author: { login: 'tester' }, body: fs.readFileSync(0, 'utf8') });
else if (key === 'issue close') issue.state = 'closed';
else if (key === 'issue reopen') issue.state = 'open';
else if (key === 'issue edit') {
  for (const l of [...all('--add-label'), ...all('--remove-label')]) if (!db.labels.includes(l)) { console.error('no label ' + l); process.exit(1); }
  issue.labels = [...new Set([...issue.labels, ...all('--add-label')])].filter(l => !all('--remove-label').includes(l));
  if (a.includes('--body-file')) issue.body = fs.readFileSync(0, 'utf8');
} else { console.error('unexpected ' + key); process.exit(1); }
// Another call may have changed the file while a read was held back.
if (key !== 'api graphql') save();
`;

function fixture(t, bodies = {}) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-issues-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const [app, bin, home, db] = ['app', 'bin', 'home', 'gh.json'].map(name => path.join(tmp, name));
  for (const dir of [app, bin, home]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(bin, 'gh'), fakeGh, { mode: 0o755 });
  const issue = (title, body) => ({ title, body, state: 'open', labels: [], comments: [] });
  const wp = (n, rows) => issue(`WP-0${n} — 작업 ${n}`, `- 스펙 — #12\n\n## 4. 완료 조건\n${rows}\n\n## 5. 검증\n- 방법 — 통합 테스트\n`);
  const state = {
    log: [], labels: ['bug'], children: [13, 14],
    issues: {
      12: issue('[Spec] 재시도', '# 재시도\n- Slug — retry\n'),
      13: wp(1, bodies[1] ?? '- [ ] HC-1 순서를 지킨다\n- [ ] R-1 한 번만 적재한다'),
      14: wp(2, bodies[2] ?? '- [ ] R-2 다섯 번만 재시도한다'),
    },
  };
  fs.writeFileSync(db, JSON.stringify(state));
  const env = { ...process.env, HOME: home, FAKE_GH: db, PATH: bin + path.delimiter + process.env.PATH,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const run = (bin, args, input) => spawnSync(bin, args, { cwd: app, input, encoding: 'utf8', env });
  const git = (...args) => {
    const result = run('git', args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const cmd = (...args) => run(process.execPath, [cli, ...args]);
  const ok = (...args) => {
    const result = cmd(...args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const read = () => JSON.parse(fs.readFileSync(db));
  const change = action => { const data = read(); action(data); fs.writeFileSync(db, JSON.stringify(data)); };
  const hook = (type, extra = {}, session = 's1') => {
    const result = run(process.execPath, [cli, 'event'], JSON.stringify({ hook_event_name: type, session_id: session, cwd: app, ...extra }));
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  // Claude Code sends an object. Codex sends the output text.
  let calls = 0;
  const response = stdout => calls++ % 2 ? stdout : { stdout };
  const bash = (stdout = '', session) => hook('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'x' }, tool_response: response(stdout) }, session);
  const stop = (message = '', session) => hook('Stop', { last_assistant_message: message }, session);
  const track = () => bash(ok('load', '12'));
  const commit = name => { fs.writeFileSync(path.join(app, name), name); git('add', name); git('commit', '-qm', name); };
  const work = n => { git('switch', '-qc', `autopilot-wp/retry/WP-0${n}-x`, 'autopilot/retry'); commit('wp' + n + Date.now()); };
  const merge = n => { git('switch', '-q', 'autopilot/retry'); git('merge', '-q', '--no-ff', '--no-edit', `autopilot-wp/retry/WP-0${n}-x`); };
  git('init', '-qb', 'main');
  commit('seed');
  git('switch', '-qc', 'autopilot/retry');
  const pass = [process.execPath, '-e', '0'];
  const red = [process.execPath, '-e', 'process.exit(7)'];
  return { app, env, home, git, cmd, ok, read, change, bash, stop, track, commit, work, merge, pass, red, get: n => read().issues[n] };
}

test('labels: create only what is missing and report denied access as a failure', t => {
  const { ok, cmd, read, change } = fixture(t);
  assert.match(ok('labels'), /tester[\s\S]*o\/r \(PRIVATE\)[\s\S]*CREATED {2}🚧 진행 중[\s\S]*CREATED {2}🙋 확인 필요/);
  assert.match(ok('labels'), /EXISTS {3}🚧 진행 중/);
  assert.equal(read().labels.length, 3);
  assert.notEqual(cmd('labels', '--al').status, 0, 'an unknown option is not ignored');
  change(db => { db.labels = []; db.denied = true; });
  const denied = cmd('labels');
  assert.equal(denied.status, 1);
  assert.match(denied.stdout, /FAILED .*403/);
  change(db => { db.old = true; });
  assert.match(cmd('labels').stderr, /Update gh/);
});

test('config: one command serves both events and clients', t => {
  const { hooks } = JSON.parse(fixture(t).ok('config'));
  assert.deepEqual(Object.keys(hooks), ['PostToolUse', 'Stop']);
  assert.ok(hooks.Stop[0].hooks[0].command.endsWith("issues.mjs' event"));
});

test('load: rejects unusable issues and reports later edits', t => {
  const { ok, cmd, change } = fixture(t);
  assert.match(ok('load', '#12'), /HC-1 순서를 지킨다[\s\S]*WP-01 #13 open · attempts 0\/2 · \[ \] HC-1 \[ \] R-1/);
  change(db => { db.issues[13].body = db.issues[13].body.replace('순서', '순번').replace('[ ] R-1', '[x] R-1'); });
  assert.match(ok('load', '12'), /WP-01 — 작업 1 · #13 · CHANGED/);
  change(db => { db.issues[13].body = db.issues[13].body.replace('[x] R-1', '[ ] R-1'); });
  assert.doesNotMatch(ok('load', '12'), /CHANGED/);
  assert.match(cmd('load', '13').stderr, /Is it a spec issue/);
  change(db => { db.issues[14].body = '- [ ] R-2 a\n- [ ] R-2 b'; });
  assert.match(cmd('load', '12').stderr, /Duplicate checkbox R-2/);
  assert.match(cmd('verify', 'WP-09', 'R-1', '--', 'true').stderr, /not a waypoint/);
});

test('verify: a passing check ticks at once, but only a merged result closes the issue', t => {
  const { ok, cmd, get, track, bash, work, merge, pass, red, commit } = fixture(t);
  assert.match(track().hookSpecificOutput.additionalContext, /Issue hooks active for #12/);
  work(1);
  bash();
  assert.deepEqual(get(13).labels, [PROGRESS]);

  const failed = cmd('verify', 'WP-01', 'HC-1', '--', ...red);
  assert.equal(failed.status, 7);
  assert.match(get(13).body, /- \[ \] HC-1/);
  assert.match(ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass), /branch result only/);
  assert.match(get(13).body, /- \[x\] HC-1 순서를 지킨다\n- \[x\] R-1/);
  assert.equal(get(13).state, 'open');

  merge(1);
  ok('verify', 'WP-01', 'HC-1', '--', ...pass);
  assert.equal(get(13).state, 'open');
  ok('verify', 'WP-01', 'R-1', '--', ...pass);
  assert.equal(get(13).state, 'closed');
  assert.deepEqual(get(13).labels, []);

  // A later regression reopens it.
  commit('later');
  cmd('verify', 'WP-01', 'R-1', '--', ...red);
  assert.equal(get(13).state, 'open');
  assert.match(get(13).body, /- \[ \] R-1/);
  assert.deepEqual(get(13).labels, [PROGRESS]);
});

test('verify: a body edited on the web keeps its text and CRLF line endings', t => {
  const { ok, get, change, work, pass } = fixture(t);
  change(db => { for (const n of [12, 13]) db.issues[n].body = db.issues[n].body.replaceAll('\n', '\r\n'); });
  const before = get(13).body;
  ok('load', '12');
  work(1);
  ok('verify', 'WP-01', 'HC-1', '--', ...pass);
  assert.equal(get(13).body, before.replace('[ ] HC-1', '[x] HC-1'));
});

test('verify: unfinished commands, dirty trees and unknown IDs never count', t => {
  const { app, ok, cmd, get, read, track, work, merge, pass } = fixture(t);
  track();
  work(1);
  merge(1);
  const before = read().log.length;
  assert.equal(cmd('verify', 'WP-01', 'HC-1', '--', 'no-such-command').status, 1);
  const wrapper = fileURLToPath(new URL('hooks.mjs', import.meta.url));
  for (const wrapped of [['sh', '-c', 'no-such-command'], [process.execPath, wrapper, 'run', '--', 'no-such-command']]) {
    assert.match(cmd('verify', 'WP-01', 'HC-1', '--', ...wrapped).stderr, /Issue unchanged\. exit 127/);
  }
  assert.match(cmd('verify', 'WP-01', 'HC-9', '--', ...pass).stderr, /Known: HC-1, R-1/);
  assert.equal(read().log.length, before);
  fs.writeFileSync(path.join(app, 'seed'), 'dirty');
  assert.match(ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass), /branch result only/);
  assert.equal(get(13).state, 'open');
});

test('verify: a failed issue update is not reported as success', t => {
  const { cmd, change, track, work, pass } = fixture(t);
  track();
  work(1);
  change(db => { db.down = true; });
  const result = cmd('verify', 'WP-01', 'HC-1', '--', ...pass);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ended with exit 0, but the issue was not updated/);
});

test('stop: blocks a missing merged check once and stays silent when nothing differs', t => {
  const { ok, cmd, read, track, stop, bash, work, merge, pass, red } = fixture(t);
  track();
  assert.deepEqual(stop(), {});
  work(1);
  ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass);
  assert.deepEqual(stop(), {}, 'unmerged work may continue later');
  merge(1);
  const blocked = stop();
  assert.equal(blocked.decision, 'block');
  assert.match(blocked.reason, /WP-01 \(#13\) is merged, but HC-1, R-1 have no check/);
  assert.match(stop().systemMessage, /Unresolved/);
  assert.deepEqual(stop('', 'other session'), {});

  // A known failure is visible in the issue. It is not an omission.
  cmd('verify', 'WP-01', 'HC-1,R-1', '--', ...red);
  assert.deepEqual(stop(), {});
  const calls = read().log.length;
  bash();
  stop();
  assert.equal(read().log.length, calls, 'no network call without a change');
});

test('hold: the final report and the issue must agree', t => {
  const { ok, get, change, track, bash, stop, work, merge, pass } = fixture(t);
  track();
  work(1);
  const report = verdict => `## autopilot · retry · ${verdict}\nIntegration — x`;
  assert.match(stop(report('HOLD')).reason, /no issue shows it/);
  ok('hold', 'WP-01', '--reason', '재시도 간격을 정해야 함');
  assert.deepEqual(get(13).labels, [HOLD]);
  assert.match(get(13).comments[0].body, /^재시도 간격을 정해야 함\n/);

  // A resumed run sees the question and the answer. Other people only comment.
  const say = (login, body) => change(db => db.issues[13].comments.push({ author: { login }, body }));
  say('tester', '30초로 해줘');
  say('other', '1분이 낫지 않나요?');
  const thread = /Held — 재시도 간격을 정해야 함\nReply from the user \(tester\) — 30초로 해줘\nComment from \(other\) — 1분이/;
  assert.match(ok('load', '12'), thread);
  assert.match(ok('replies', 'WP-01'), thread);
  assert.deepEqual(stop(report('HOLD')), {}, 'a reload keeps the session');
  assert.match(stop(report('LANDED')).reason, /unfinished: WP-01 \(on hold\), WP-02/);

  // Passing checks do not answer the open question.
  merge(1);
  ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass);
  assert.deepEqual([get(13).state, get(13).labels], ['open', [HOLD]]);
  ok('start', 'WP-01');
  assert.deepEqual(get(13).labels, [PROGRESS]);
  ok('verify', 'WP-01', 'HC-1', '--', ...pass);
  assert.equal(get(13).state, 'closed');

  ok('hold', 'SPEC', '--reason', '기존 테스트 실패');
  assert.deepEqual(get(12).labels, [HOLD]);
  // An interrupted session must not lose the answer. Only "start SPEC" ends the hold.
  change(db => db.issues[12].comments.push({ author: { login: 'tester' }, body: '중단해줘' }));
  for (let i = 0; i < 2; i++) assert.match(ok('load', '12'), /Held — 기존 테스트 실패\nReply from the user \(tester\) — 중단해줘/);
  assert.match(stop(report('LANDED')).reason, /spec issue is still on hold/);
  ok('start', 'SPEC');
  assert.deepEqual(get(12).labels, []);
});

test('acceptance: only the user can check an exempt row', t => {
  const { ok, cmd, get, change, track, stop, work, merge, pass, red } = fixture(t, {
    1: '- [ ] R-1 한 번만 적재한다\n- [ ] HC-2 외부 보증 · Not testable: external premise',
  });
  track();
  work(1);
  merge(1);
  assert.match(cmd('check', 'WP-01', 'HC-2', '--note', 'ok').stderr, /Only the user/);
  assert.match(cmd('check', 'WP-01', 'R-1').stderr, /needs --note/);
  ok('check', 'WP-01', 'R-1', '--note', '도움말 출력 확인');
  assert.deepEqual([get(13).state, get(13).labels], ['open', [HOLD]]);
  assert.match(get(13).comments.map(c => c.body).join('\n'), /도움말 출력 확인[\s\S]*HC-2/);
  ok('verify', 'WP-02', 'R-2', '--', ...pass);
  assert.match(stop('## autopilot · retry · LANDED').reason, /unfinished: WP-02\.$/m, 'waiting for acceptance does not block');

  // A check that fails later is not something the user can accept.
  cmd('verify', 'WP-01', 'R-1', '--', ...red);
  assert.deepEqual(get(13).labels, [PROGRESS]);
  ok('verify', 'WP-01', 'R-1', '--', ...pass);
  assert.deepEqual(get(13).labels, [HOLD]);
  change(db => { db.issues[13].body = db.issues[13].body.replace('[ ] HC-2', '[x] HC-2'); });
  ok('load', '12');
  assert.equal(get(13).state, 'closed');
});

test('repair: new commits on a closed waypoint reopen it, a manual close stays closed', t => {
  const { ok, get, change, track, bash, stop, git, work, merge, commit, pass } = fixture(t);
  track();
  work(1);
  merge(1);
  ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass);
  assert.equal(get(13).state, 'closed');
  git('switch', '-q', 'autopilot-wp/retry/WP-01-x');
  commit('repair');
  bash();
  assert.deepEqual([get(13).state, get(13).labels], ['open', [PROGRESS]]);
  merge(1);
  assert.match(stop().reason, /WP-01/);

  change(db => { db.issues[14].state = 'closed'; });
  track();
  work(2);
  bash();
  assert.equal(get(14).state, 'closed');
});

test('parallel checks in separate worktrees keep both results', async t => {
  const { app, env, git, get, track, work } = fixture(t);
  track();
  for (const n of [1, 2]) work(n);
  git('switch', '-q', 'autopilot/retry');
  await Promise.all([[1, 'HC-1,R-1'], [2, 'R-2']].map(([n, ids]) => {
    const tree = path.join(app, '../wt' + n);
    git('worktree', 'add', '-q', tree, `autopilot-wp/retry/WP-0${n}-x`);
    return new Promise(done => spawn(process.execPath, [cli, 'verify', 'WP-0' + n, ids, '--', process.execPath, '-e', '0'], { cwd: tree, env }).on('close', done));
  }));
  assert.match(get(13).body, /\[x\] HC-1[\s\S]*\[x\] R-1/);
  assert.match(get(14).body, /\[x\] R-2/);
});

test('acceptance: the kind of hold survives the loss of the local record', t => {
  const { home, ok, get, change, track, work, merge, pass } = fixture(t, {
    1: '- [ ] R-1 loads once\n- [ ] HC-2 provider guarantee · Not testable: external premise',
  });
  change(db => { db.issues[13].body = db.issues[13].body.replace(/[가-힣]+/g, 'x'); });
  track();
  work(1);
  merge(1);
  ok('verify', 'WP-01', 'R-1', '--', ...pass);
  assert.match(get(13).comments.at(-1).body, /^Only you can confirm/, 'the comment follows the language of the issue');
  fs.rmSync(path.join(home, '.no-surrender'), { recursive: true });
  change(db => { db.issues[13].body = db.issues[13].body.replace('[ ] HC-2', '[x] HC-2'); });
  assert.match(ok('load', '12'), /WP-01 #13 acceptance/);
  ok('verify', 'WP-01', 'R-1', '--', ...pass);
  assert.equal(get(13).state, 'closed');
});

test('replies: a note written by the script is never an answer from the user', t => {
  const { ok, get, track, work, merge } = fixture(t);
  track();
  work(1);
  merge(1);
  ok('hold', 'WP-01', '--reason', '간격은?');
  ok('check', 'WP-01', 'R-1', '--note', '출력 확인');
  assert.equal(get(13).comments.length, 2);
  assert.doesNotMatch(ok('load', '12'), /Reply from the user/);
  assert.equal(ok('replies', 'WP-01').trim(), 'Held — 간격은?');
});

test('criteria: new wording drops the old evidence and reopens finished work', t => {
  const { ok, get, change, track, work, merge, pass } = fixture(t);
  track();
  work(1);
  merge(1);
  ok('verify', 'WP-01', 'HC-1,R-1', '--', ...pass);
  assert.equal(get(13).state, 'closed');
  change(db => { db.issues[13].body = db.issues[13].body.replace('순서를 지킨다', '순서를 무시한다'); });
  assert.match(ok('load', '12'), /CHANGED since the last load · verify again: HC-1/);
  assert.deepEqual([get(13).state, get(13).labels], ['open', [PROGRESS]]);
  assert.match(get(13).body, /\[ \] HC-1[\s\S]*\[x\] R-1/);

  // The same holds when nobody loads the spec again.
  ok('verify', 'WP-01', 'HC-1', '--', ...pass);
  change(db => { db.issues[13].body = db.issues[13].body.replace('한 번만', '두 번만'); });
  ok('verify', 'WP-01', 'HC-1', '--', ...pass);
  assert.equal(get(13).state, 'open');
  assert.match(get(13).body, /\[x\] HC-1[\s\S]*\[ \] R-1/);
});

test('load: a reload can skip unchanged text', t => {
  const { ok, change } = fixture(t);
  ok('load', '12');
  // The reply is longer than one pipe buffer.
  change(db => { db.issues[14].body = db.issues[14].body.replace('다섯', '여섯') + '설명 '.repeat(40000); });
  const out = ok('load', '12', '--changed');
  assert.match(out, /여섯 번만[\s\S]*# Status/);
  assert.doesNotMatch(out, /순서를 지킨다/);
});

test('load: dependencies come from GitHub, and a broken plan is refused', t => {
  const { ok, cmd, change } = fixture(t);
  change(db => { db.issues[14].blockedBy = [13, 99]; });
  assert.match(ok('load', '12'), /WP-02 #14 open · blocked by WP-01, #99 \(open\)/);
  change(db => { db.issues[13].blockedBy = [14]; });
  assert.match(cmd('load', '12').stderr, /Dependency cycle: WP-01, WP-02/);
  change(db => { db.issues[13].blockedBy = []; db.issues[14].title = '재시도 (WP-02)'; });
  assert.match(cmd('load', '12').stderr, /#14 .*does not start with "WP-NN"/);
});

test('load: the skill templates parse', t => {
  const { ok, change } = fixture(t);
  const template = name => fs.readFileSync(new URL(`../skills/${name}/SKILL.md`, import.meta.url), 'utf8').match(/```markdown\n([\s\S]*?)```/)[1];
  change(db => {
    db.issues[12].body = template('flight-plan').replace('<slug>', 'retry');
    db.issues[13].body = template('waypoints').replace('<HC-ID or R-ID>', 'HC-1');
  });
  assert.match(ok('load', '12'), /# Spec #12 · retry[\s\S]*WP-01 #13 open · attempts 0\/2 · \[ \] HC-1/);
});

test('load: a check that finishes meanwhile is not overwritten', async t => {
  const { app, env, get, change, track, stop, work, merge, pass } = fixture(t);
  track();
  work(1);
  merge(1);
  const start = (...args) => new Promise(done => spawn(process.execPath, [cli, ...args], { cwd: app, env }).on('close', done));
  change(db => { db.slow = 700; });
  const load = start('load', '12');
  await new Promise(done => setTimeout(done, 350));
  await Promise.all([load, start('verify', 'WP-01', 'HC-1,R-1', '--', ...pass)]);
  assert.equal(get(13).state, 'closed');
  assert.match(stop('## autopilot · retry · LANDED').reason, /unfinished: WP-02\.$/);
});

test('resume: base and corrective attempts survive a new session', t => {
  const { ok, cmd, git, track, work, commit } = fixture(t);
  git('switch', '-q', 'main');
  git('branch', '-qD', 'autopilot/retry');
  const base = git('rev-parse', 'HEAD');
  assert.match(ok('load', '12'), new RegExp('Base — ' + base));
  git('switch', '-qc', 'autopilot/retry');
  commit('terms');
  track();
  work(1);
  for (let i = 0; i < 2; i++) ok('retry', 'WP-01');
  assert.match(cmd('retry', 'WP-01').stderr, /2\/2 corrective attempts/);
  assert.match(ok('load', '12'), new RegExp('Base — ' + base + '[\\s\\S]*WP-01 #13 progress · attempts 2/2'));
  ok('retry', 'WP-01', '--note', '한 번 더 해줘');
  assert.match(ok('load', '12'), /WP-01 #13 progress · attempts 3\/2/);
});

test('hooks: tracking needs the load output, not the spelling of the command', t => {
  const { ok, cmd, bash, stop } = fixture(t);
  const report = '## autopilot · retry · LANDED';
  const out = ok('load', '12');
  assert.deepEqual(bash('grep "issues.mjs load 12" SKILL.md'), {});
  assert.deepEqual(stop(report), {});
  assert.match(bash(out).hookSpecificOutput.additionalContext, /Issue hooks active for #12/);
  assert.deepEqual(bash(out, 's2'), {}, 'old output cannot take over the tracking');
  assert.match(stop(report).reason, /unfinished/);
  assert.match(cmd('verify', '--spce', '12').stderr, /spce/);
});

test('hooks: an idle command does not wait for a running update', t => {
  const { home, track, bash, work } = fixture(t);
  track();
  work(1);
  bash();
  const dir = path.join(home, '.no-surrender/issues');
  const lock = path.join(dir, fs.readdirSync(dir)[0] + '.lock');
  fs.mkdirSync(lock);
  const start = Date.now();
  assert.deepEqual(bash(), {});
  assert.ok(Date.now() - start < 5000);
  fs.rmSync(lock, { recursive: true });
});
