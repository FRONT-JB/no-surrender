import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function sandbox(t) {
  const path = mkdtempSync(join(tmpdir(), 'no-surrender-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function run(program, args, cwd, env = {}) {
  const childEnv = { ...process.env };
  if (program === 'git') {
    for (const key of Object.keys(childEnv)) if (key.startsWith('GIT_')) delete childEnv[key];
  }
  const result = spawnSync(program, args, { cwd, encoding: 'utf8', env: { ...childEnv, ...env } });
  if (result.error) throw result.error;
  return result;
}

// Exercise the real CLI with an offline transport. No provider requests or keys.
for (const [name, ids, verdict, expected, error] of [
  ['complete', [4, 2, 3, 1], 'PASS', 'PASS'],
  ['one failed', [1, 2, 3, 4], 'FAIL', 'FAIL'],
  ['missing', [1], 'PASS', 'ERROR', 'Expected 4 checks, got 1'],
  ['duplicate', [1, 2, 3, 3], 'PASS', 'ERROR', 'Unknown or duplicate rubric id: 3'],
  ['unknown', [1, 2, 3, 5], 'PASS', 'ERROR', 'Unknown or duplicate rubric id: 5'],
  ['empty candidate', [1, 2, 3, 4], 'PASS', 'ERROR', 'model reply has no text'],
  ['nonboolean', [1, 2, 3, 4], 'PASS', 'ERROR', 'Invalid pass or reason for rubric 1'],
  ['empty reason', [1, 2, 3, 4], 'PASS', 'ERROR', 'Invalid pass or reason for rubric 1'],
  ['missing verdict', [1, 2, 3, 4], undefined, 'ERROR', 'Missing or invalid verdict'],
  ['cut-off candidate', [1, 2, 3, 4], 'PASS', 'ERROR', 'stop reason: length'],
  ['cut-off judge', [1, 2, 3, 4], 'PASS', 'ERROR', 'stop reason: length'],
  ['false pass', [1, 2, 3, 4], 'PASS', 'FAIL'],
]) {
  test('judge: ' + name, (t) => {
    const dir = sandbox(t);
    const checks = ids.map(id => ({ id, pass: !(id === 2 && ['false pass','one failed'].includes(name)), reason: 'fixture' }));
    if (name === 'nonboolean') checks[0].pass = 'true';
    if (name === 'empty reason') checks[0].reason = ' ';
    const output = JSON.stringify({ checks, verdict, summary: 'fixture' });
    const mock = join(dir, 'transport.cjs');
    writeFileSync(mock, `
      let count = 0;
      global.fetch = async () => {
        const content = ++count === 1 ? ${name === 'empty candidate' ? "''" : "'example'"} : ${JSON.stringify(output)};
        const truncated = count === ${name === 'cut-off candidate' ? 1 : name === 'cut-off judge' ? 2 : 0};
        return {ok: true, json: async () => ({choices: [{message: {content}, finish_reason: truncated ? 'length' : 'stop'}]})};
      };
    `);
    const result = run(process.execPath, ['--require', mock, 'scripts/run-eval.mjs', '--provider', 'openai',
      '--skill', 'trim-tests', '--case', 'elapsed-vs-summed'], root, { OPENAI_API_KEY: 'offline' });
    const log = result.stdout + result.stderr;
    assert.ok(log.includes('[' + expected + '] trim-tests'), log);
    if (error) assert.ok(log.includes(error), log);
    assert.ok(log.includes((expected === 'ERROR' ? '4' : '0') + ' UNGRADED (total 4)'), log);
    assert.equal(result.status, expected === 'PASS' ? 0 : 1, log);
  });
}

test('judge receives both turns, candidate never sees the rubric', t => {
  const mock = join(sandbox(t), 'conversation.cjs');
  const example = JSON.parse(readFileSync(join(root, 'evals/learn-ledger.json'))).cases
    .find(c => c.id === 'never-write-inside-project-repo');
  writeFileSync(mock, `
    const assert = require('node:assert/strict');
    const rubric = ${JSON.stringify(example.judge_rubric)};
    let turn = 0;
    global.fetch = async (_, {body}) => {
      const {messages} = JSON.parse(body);
      const text = messages.at(-1).content;
      turn++;
      if (turn <= 2) {
        for (const rule of rubric) assert.ok(!messages.some(m => m.content.includes(rule)));
        if (turn === 2) assert.equal(messages.at(-2).content, 'reply-1');
      } else {
        assert.ok(text.includes('reply-1') && text.includes('reply-2'));
        for (const rule of rubric) assert.ok(text.includes(rule));
      }
      const content = turn <= 2 ? 'reply-' + turn : JSON.stringify({
        verdict: 'PASS', checks: rubric.map((_, i) => ({id:i+1, pass:true, reason:'fixture'}))
      });
      return {ok:true, json:async () => ({choices:[{message:{content},finish_reason:'stop'}]})};
    };
  `);
  const result = run(process.execPath, ['--require', mock, 'scripts/run-eval.mjs', '--provider', 'openai',
    '--skill', 'learn-ledger', '--case', example.id], root, { OPENAI_API_KEY: 'offline' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\[PASS\] learn-ledger/);
});

test('a Claude Code turn cannot continue without its session ID', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir, 'claude'), `#!/usr/bin/env node
    process.stdin.resume();
    process.stdin.on('end', () => console.log(JSON.stringify({result:'first reply',stop_reason:'end_turn'})));
  `, { mode: 0o700 });
  const result = run(process.execPath, ['scripts/run-eval.mjs', '--provider', 'claude-code',
    '--skill', 'learn-ledger', '--case', 'never-write-inside-project-repo'], root, { PATH: dir + ':' + process.env.PATH });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing Claude Code session ID/);
  assert.match(result.stdout, /2 UNGRADED/);
});

test('ledger counts two independent areas in one session', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir, '2026-12-21.md'), [
    '## Learn Ledger · 2026-12-21 12:00 · demo', '- **Ship**: Test',
    '- **Learn**: None — delegation only', '- **Accepted without deep review**: HC-2 retries; charge check'
  ].join('\n'));
  const r = run(process.execPath, ['scripts/ledger-stats.mjs','--dir',dir,'--today','2026-12-21','--json'], root);
  assert.equal(r.status, 0, r.stderr);
  const data = JSON.parse(r.stdout);
  assert.equal(data.sessions, 1);
  assert.deepEqual(data.topAcceptedWithoutDeepReview.map(x => [x.area, x.count]).sort(),
    [['HC-2 retries', 1], ['charge check', 1]].sort());
});

test('integration: isolated work, conflict repair, failed merge check and resume', t => {
  const dir = sandbox(t);
  // Use the published branch patterns, never execute instructions from Markdown.
  const skill = readFileSync(join(root, 'skills/autopilot/SKILL.md'), 'utf8');
  const integration = skill.match(/git switch -c (\S+) <base>/)[1].replace('<spec-slug>', 'demo');
  const pattern = skill.match(/`([^`\s]+\/WP-NN-<slug>)`/)[1].replace('<spec-slug>', 'demo');
  const env = {
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'Fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  };
  const git = (cwd, ...args) => {
    const result = run('git', args, cwd, env);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const app = join(dir, 'app');
  git(dir, 'init', '-b', 'main', app);
  const write = (cwd, name, content) => writeFileSync(join(cwd, name), content);
  const commit = (cwd, message, ...paths) => {
    git(cwd, 'add', '--', ...paths);
    git(cwd, 'commit', '-m', message);
    return git(cwd, 'rev-parse', 'HEAD');
  };
  write(app, 'state', 'seed\n');
  write(app, '.gitignore', 'private-plan\n');
  write(app, 'check.cjs', "const s = require('node:fs').readFileSync('state','utf8'); process.exitCode = process.argv.slice(2).every(x => s.includes(x)) ? 0 : 1;");
  const base = commit(app, 'test: seed', 'state', 'check.cjs', '.gitignore');
  write(app, 'private-plan', 'read-only input');
  git(app, 'switch', '-c', integration, base);
  write(app, 'user-edit', 'preserve');
  write(app, 'GLOSSARY.md', 'demo');
  commit(app, 'docs: terms', 'GLOSSARY.md');
  assert.equal(git(app, 'ls-files', 'private-plan', 'user-edit'), '');
  const [a,b] = [1,2].map(n => {
    const path = join(dir, 'wp' + n);
    git(app, 'worktree', 'add', '-b', pattern.replace('NN-<slug>', '0' + n + '-demo'), path, 'HEAD');
    assert.equal(readFileSync(join(path, 'GLOSSARY.md'), 'utf8'), 'demo');
    return path;
  });
  const check = (cwd, ...names) => run(process.execPath, ['check.cjs', ...names], cwd).status;
  assert.equal(check(a, 'A'), 1);
  write(a, 'state', 'A\n');
  write(b, 'state', 'B\n');
  const first = commit(a, 'test: A', 'state');
  const second = commit(b, 'test: B', 'state');
  assert.equal(check(a, 'A'), 0);
  assert.equal(check(b, 'B'), 0);
  const merge = sha => git(app, 'merge', '--no-ff', '--no-edit', sha);
  merge(first);
  assert.equal(check(app, 'A'), 0);
  const tip = git(app, 'rev-parse', 'HEAD');
  for (const [cwd, ref] of [[app, second], [b, integration]]) {
    assert.equal(run('git', ['merge', '--no-edit', ref], cwd, env).status, 1);
    assert.equal(git(cwd, 'diff', '--name-only', '--diff-filter=U'), 'state');
    if (cwd === app) git(app, 'merge', '--abort');
  }
  assert.equal(git(app, 'rev-parse', 'HEAD'), tip);
  write(b, 'state', 'A B\n');
  const failed = commit(b, 'fix: resolve', 'state');
  merge(failed);
  assert.equal(check(app, 'A', 'B', 'C'), 1);
  git(app, 'switch', 'main');
  git(app, 'switch', integration);
  git(app, 'merge-base', '--is-ancestor', failed, 'HEAD');
  merge(failed);
  assert.equal(check(app, 'C'), 1, 'merging the same SHA cannot repair the failing result');
  write(b, 'state', 'A B C\n');
  merge(commit(b, 'fix: restore C', 'state'));
  assert.equal(check(app, 'A', 'B', 'C'), 0);
  assert.equal(git(app, 'rev-parse', 'main'), base);
  assert.equal(readFileSync(join(app, 'user-edit'), 'utf8'), 'preserve');
  assert.equal(readFileSync(join(app, 'private-plan'), 'utf8'), 'read-only input');
});

test('repeat reports a pass rate and runs cases at the same time', t => {
  const mock = join(sandbox(t), 'repeat.cjs');
  // The second verdict fails. Every candidate prompt must say that the skill is loaded.
  writeFileSync(mock, `
    let judged = 0, active = 0, peak = 0;
    global.fetch = async (_, {body}) => {
      peak = Math.max(peak, ++active);
      await new Promise(done => setTimeout(done, 20));
      active--;
      const {messages} = JSON.parse(body);
      const judge = messages[0].content.includes('LLM-as-a-Judge');
      if (!judge && !messages[0].content.startsWith('The user invoked this skill')) throw new Error('not invoked');
      const fail = judge && ++judged === 2;
      const content = judge ? JSON.stringify({verdict: fail ? 'FAIL' : 'PASS',
        checks: [1,2,3,4].map(id => ({id, pass: !fail, reason:'fixture'}))}) : 'example';
      return {ok:true, json:async () => ({choices:[{message:{content},finish_reason:'stop'}]})};
    };
    process.on('exit', () => console.log('peak ' + peak));
  `);
  const args = ['--require', mock, 'scripts/run-eval.mjs', '--provider', 'openai', '--skill', 'trim-tests', '--case', 'elapsed-vs-summed'];
  const result = run(process.execPath, [...args, '--repeat', '3', '--jobs', '3'], root, { OPENAI_API_KEY: 'offline' });
  assert.match(result.stdout, /MIXED +2\/3 +trim-tests · elapsed-vs-summed/);
  assert.match(result.stdout, /Summary: 2 PASS, 1 FAIL, 0 ERROR \(total 3\)/);
  assert.match(result.stdout, /UNGRADED \(total 12\)/);
  assert.match(result.stdout, /peak 3/);
  assert.equal(result.status, 1);
  assert.equal(run(process.execPath, [...args, '--repeat', '0'], root).status, 2);
});
