import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { folder, hash, nonce, ownerFile, read, scope, week, write } from './local.mjs';
import { checkRecord, instruction, recover, update } from './record.mjs';

export const unavailable = 'Interview not restored. Freshness or storage is unverified. Use the latest user correction or a matching manual checkpoint in ~/.no-surrender/interviews/. Restart grill-back with known facts if needed. Never infer a missing decision.';
const draft = /^([a-f0-9]{24})\.([a-f0-9]{12})\.json$/;
const guard = /^([a-f0-9]{24})\.([a-f0-9]{12})\.(\d+)\.(ready|plan|pending|saving|writing|retained|unknown)\.([a-f0-9]{12})\.(\d+)\.turn$/;
const expired = file => Date.now() - ownerFile(file).mtimeMs >= week;

// The empty guard carries the turn, never the prompt. Renaming it invalidates a
// snapshot before the next answer, including compaction in the middle of a turn.
function mark(dir, previous, info) {
  const next = [info.id, info.key, info.seq, info.mode, info.turn, info.time, 'turn'].join('.');
  if (previous) fs.renameSync(path.join(dir, previous), path.join(dir, next));
  else fs.writeFileSync(path.join(dir, next), '', { flag: 'wx', mode: 0o600 });
  return next;
}

function sweep(dir, names) {
  for (const name of names) {
    if (!draft.test(name) && !guard.test(name)) continue;
    const file = path.join(dir, name);
    try {
      const match = guard.exec(name);
      const record = match && path.join(dir, match[1] + '.' + match[2] + '.json');
      // Guard renames preserve their creation mtime. Age live drafts by content.
      const stale = record && fs.existsSync(record) ? expired(record) : expired(file);
      if (stale) fs.unlinkSync(file);
    } catch { /* Leave unfamiliar or inaccessible entries alone. */ }
  }
}

// Match a whole phrase. For example, a bound must not be a suffix of another bound.
function containsValue(text, value) {
  const literal = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(?:^|[^\\p{L}\\p{N}])' + literal + '(?![\\p{L}\\p{N}])', 'u').test(text);
}

// The spec lives in a GitHub issue. Any lookup failure keeps the private copy.
// Allow a minute of clock difference between this machine and GitHub.
function published(root, number, start) {
  const result = spawnSync('gh', ['issue', 'view', number, '--json', 'body,state,updatedAt'], {
    cwd: root, encoding: 'utf8', timeout: 8000, maxBuffer: 1024 * 1024, env: { ...process.env, GH_PROMPT_DISABLED: '1' },
  });
  if (result.status !== 0) return;
  const issue = JSON.parse(result.stdout);
  if (issue.state === 'OPEN' && Date.parse(issue.updatedAt) >= start - 60000) return issue.body.replaceAll('\r\n', '\n');
}

// Accept only the documented report and spec subset that can be checked
// mechanically. Headings may be translated. Values that changed keep the private copy.
function saved(root, data, receipt, report, start) {
  const slug = receipt.handoff;
  if (Object.keys(receipt).length !== 1 || typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
  const lines = report.split(/\r?\n/).map(s => s.trimEnd()).filter(Boolean);
  const number = lines[2]?.match(/^Spec — #(\d+) https:\/\/\S+$/)?.[1];
  if (lines.length !== 8 || !number || lines[0] !== '## flight-plan · ' + slug + ' · SAVED' ||
      lines[1] !== 'Source — grill-back' ||
      !lines[3].startsWith('Coverage — ') || lines[3].includes('UNKNOWN') ||
      lines[4] !== 'Loss check — missing 0, blurred 0, reworded 0, invented 0' ||
      !lines[5].startsWith('Affected work — ') ||
      !['/', '$'].some(prefix => lines[6] === 'Next — ' + prefix + 'waypoints #' + number)) return false;
  const body = published(root, number, start);
  if (!body) return false;
  const sections = body.split(/^## /m);
  if (!isDeepStrictEqual(sections.slice(1).map(s => s.match(/^(\d)\. \S/)?.[1]), ['1', '2', '3', '4', '5', '6'])) return false;
  if (!sections[0].split('\n').includes('- Slug — ' + slug) ||
      !/^- [^\n]+ — grill-back$/m.test(sections[0])) return false;

  const rows = n => sections[n].split('\n').filter(l => l.startsWith('|') && l.endsWith('|'))
    .map(l => l.slice(1, -1).split('|').map(s => s.trim())).slice(2);
  // A translated category cannot be compared. An English one must match.
  const kinds = ['Ordering', 'Negative', 'Numeric / Bounds'];
  const decisions = rows(2), seams = rows(5), matrix = rows(6);
  const constraints = [...sections[3].matchAll(/^- (HC-\d+) · ([^:\n]+): (.+)$/gm)];
  const items = Object.entries(data.items);
  if (!items.length || !matrix.length || !seams.length || items.every(([, i]) => i.status === 'tentative')) return false;
  if (new Set(matrix.map(r => r[0])).size !== matrix.length || new Set(seams.map(r => r[0])).size !== seams.length) return false;
  if (matrix.some(row => !/^(HC|R)-\d+$/.test(row[0]) || row.length !== 5 || row.some(cell => !cell) ||
      !seams.some(s => s.length === 5 && s[0] === row[4]))) return false;
  return items.every(([id, item]) => {
    if (item.status === 'tentative') return true;
    if (!['confirmed', 'assumed', 'delegated'].includes(item.status)) return false;
    if (item.kind) {
      if (item.status !== 'confirmed') return false;
      const matches = constraints.filter(([, , kind, value]) => (kind === item.kind || !kinds.includes(kind)) && value === item.value);
      if (matches.length !== 1) return false;
      const criteria = matrix.filter(r => r[0] === matches[0][1]);
      return criteria.length === 1 && (!item.condition || criteria[0][2] === item.condition) &&
        containsValue(criteria[0][3], item.value);
    }
    if (['risk', 'invariant', 'direction'].includes(id) && item.source === 'user' && !item.condition &&
        sections[1].split('\n').some(l => l.endsWith(' — ' + item.value))) return true;
    const source = { assumed: 'assumed', confirmed: 'User', delegated: 'Delegated' }[item.status];
    const covered = matrix.some(r => item.condition ? r[2] === item.condition :
      containsValue(r[1], item.value) || containsValue(r[3], item.value));
    return covered && decisions.some(row => row.length === 4 && row[0] === item.value &&
      (!item.condition || row[2] === item.condition) && row[3].split(' ')[0] === source);
  });
}

export function interview(event, client) {
  const { hook_event_name: type, session_id: session, source, prompt = '' } = event;
  if (!['UserPromptSubmit', 'Stop', 'SessionStart'].includes(type) || event.agent_id) return;
  if (typeof session !== 'string' || !session || session.length > 256) return;
  const root = fs.realpathSync(event.cwd);
  const id = hash(JSON.stringify([scope(root), client, session])).slice(0, 24);
  const submit = type === 'UserPromptSubmit';
  const command = submit && /^[/$]([a-z-]+)(?=\s|$)/.exec(prompt.trimStart())?.[1];
  const disabled = submit && /(?:^|\s)--no-file(?:\s|$)/.test(prompt);
  if (command === 'compass' && !disabled) return;
  const launch = command === 'grill-back' && !disabled;
  const dir = folder('drafts', launch);
  if (!dir) return;
  if (type === 'SessionStart') {
    sweep(dir, fs.readdirSync(dir));
    if (!['resume', 'compact'].includes(source)) return;
  }
  const names = fs.readdirSync(dir).filter(s => s.startsWith(id + '.') && guard.test(s));
  if (names.length > 1) return unavailable;
  const prev = names[0];
  if (prev) ownerFile(path.join(dir, prev));
  const [, , key, seq, mode, turn, start] = prev ? guard.exec(prev) : [];
  const file = path.join(dir, id + '.' + key + '.json');
  const close = () => fs.unlinkSync(path.join(dir, prev));
  const current = { id, key, seq: Number(seq), mode, turn, time: Number(start) };
  const pending = ['pending', 'saving', 'writing'].includes(mode);
  const turnId = hash(String(event.turn_id || event.prompt_id || '')).slice(0, 12);
  const next = Number(seq || 0) + 1;
  const token = key + '.' + next;
  if (launch || disabled || (command && command !== 'flight-plan')) {
    if (prev) close();
    if (!launch) return;
    const fresh = nonce();
    mark(dir, null, { id, key: fresh, seq: 1, mode: 'pending', turn: turnId, time: Date.now() });
    return instruction(fresh + '.1', false);
  }
  if (!prev) return;
  if (mode === 'unknown') return type === 'SessionStart' ? unavailable : undefined;
  const load = () => {
    if (expired(file)) throw new Error('Expired');
    return checkRecord(read(file, 65536), key);
  };
  if (type === 'SessionStart') {
    if (pending || mode === 'retained') return unavailable;
    return recover(load(), file, token, mode === 'plan');
  }
  if (submit) {
    const plan = command === 'flight-plan' || mode === 'plan' || mode === 'retained';
    mark(dir, prev, { id, key, seq: next, mode: pending ? 'unknown' : plan ? 'saving' : 'pending',
      turn: turnId, time: Date.now() });
    if (pending) return unavailable;
    if (command === 'flight-plan') return instruction(token, true);
    return;
  }
  if (!pending || mode === 'writing' || turnId !== turn || event.stop_hook_active) return;
  const answer = event.last_assistant_message?.trim() || '';
  const line = answer.split(/\r?\n/).at(-1);
  const prefix = 'ns:' + key + '.' + seq + ' ';
  if (!line.startsWith(prefix) || answer.split(/^ns:/m).length !== 2) {
    return 'No matching interview update. Use a manual checkpoint if you need to resume.';
  }
  const payload = line.slice(prefix.length);
  const old = current.seq === 1 ? null : load();
  const plan = mode === 'saving';
  const change = payload === '=' ? null : JSON.parse(payload);
  if (plan && change?.handoff) {
    if (!saved(root, old, change, answer, current.time)) {
      mark(dir, prev, { ...current, mode: 'retained' });
      return 'Handoff not verified. Private draft retained. Check the spec and source before continuing.';
    }
    // Claim the exact pending turn before deleting only this private copy.
    close();
    fs.unlinkSync(file);
    return;
  }
  if (!change && (!old || payload !== '=')) return unavailable;
  const data = change ? update(old, key, change) : old;
  const changed = !isDeepStrictEqual(old?.items, data.items);
  // Only one Stop can claim this turn. A duplicate cannot overwrite a later revision.
  const claimed = changed ? mark(dir, prev, { ...current, mode: 'writing' }) : prev;
  if (changed) write(file, data);
  mark(dir, claimed, { ...current, mode: plan && !changed ? 'plan' : 'ready' });
}
