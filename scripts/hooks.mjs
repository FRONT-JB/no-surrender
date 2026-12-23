#!/usr/bin/env node
// Optional, advisory local hooks. "config" writes only to stdout.
import { fileURLToPath } from 'node:url';
import { interview, unavailable } from './hooks/interview.mjs';
import { compare, run } from './hooks/verify.mjs';

const [action, client, ...flags] = process.argv.slice(2);
const quote = s => "'" + s.replaceAll("'", "'\\''") + "'";
const cli = [process.execPath, fileURLToPath(import.meta.url)].map(quote).join(' ');
const recovery = flags.includes('--recovery');
const reminder = flags.includes('--reminder');
const valid = ['codex', 'claude'].includes(client) && flags.length &&
  flags.every(f => ['--recovery', '--reminder'].includes(f));

function config() {
  const command = [cli, 'event', client, ...flags].join(' ');
  const hooks = {};
  const add = (name, matcher, timeout = 5) => {
    hooks[name] = [{ matcher, hooks: [{ type: 'command', command, timeout }] }];
  };
  add('UserPromptSubmit');
  if (recovery) {
    add('SessionStart', '^(startup|resume|compact)$');
    add('Stop', undefined, 15); // The spec handoff reads one GitHub issue.
  }
  if (reminder) add('PostToolUse', '^(Bash|Write|Edit|MultiEdit|NotebookEdit|apply_patch|shell_command|exec_command)$');
  return { hooks };
}

async function handle() {
  let body = '', type;
  try {
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      body += chunk;
      if (body.length > 1024 * 1024) return {};
    }
    const e = JSON.parse(body);
    type = e.hook_event_name;
    if (e.agent_id) return {};
    let note;
    if (recovery && type !== 'PostToolUse') {
      try { note = interview(e, client); }
      catch {
        if (type === 'Stop') return { systemMessage: 'Interview update not saved. Keep the last answer or request a manual checkpoint.' };
        if ((type === 'SessionStart' && ['resume', 'compact'].includes(e.source)) ||
            (type === 'UserPromptSubmit' && /^[/$]grill-back(\s|$)/.test(e.prompt.trimStart()))) note = unavailable;
      }
    }
    if (reminder && type === 'PostToolUse') note = compare(e.cwd);
    if (reminder && type === 'UserPromptSubmit' && /^[/$](autopilot|verify-diff)(\s|$)/.test(e.prompt.trimStart())) {
      note = 'Optional verification reminder. For an authorized check use ' + cli +
        ' run -- <command and args> in place of that command. Before reusing it, use the same invocation with compare in place of run. ' +
        'If unavailable, compare manually. Keep real output. No additional tests are authorized.';
    }
    if (note && type === 'Stop') return { systemMessage: note };
    if (note) return { hookSpecificOutput: { hookEventName: type, additionalContext: note } };
  } catch { /* Invalid events have no authority to change the session. */ }
  return {};
}

if (action === 'event') {
  console.log(JSON.stringify(valid ? await handle() : {}));
} else if (action === 'config' && valid) {
  console.log(JSON.stringify(config(), null, 2));
} else if (client === '--' && flags.length && action === 'run') {
  process.exitCode = run(process.cwd(), flags);
} else if (client === '--' && flags.length && action === 'compare') {
  console.log(compare(process.cwd(), flags));
} else {
  console.error('Usage: node scripts/hooks.mjs config <claude|codex> [--recovery] [--reminder]\n' +
    '       node scripts/hooks.mjs <run|compare> -- <command> [args...]');
  process.exitCode = 2;
}
