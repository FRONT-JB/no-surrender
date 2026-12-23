---
name: learn-ledger
description: End-of-session learning and cognitive-debt check based on Addy Osmani's Ship-vs-Learn principle. Produces a uniform retro report, runs a 1-line calibration check, and appends daily entries to ~/learn-ledger/YYYY-MM-DD.md. Invoke explicitly ("/learn-ledger", "$learn-ledger").
disable-model-invocation: true
---

# Learn Ledger

Close a coding session by measuring **Learn** alongside **Ship** and logging cognitive-debt candidates into a personal daily ledger (`~/learn-ledger/YYYY-MM-DD.md`), outside any project repo.

Use English labels and concise explanations in the user's language. Keep the saved record in English. Preserve user quotes.

## Storage & format

- **Directory**: `$LEARN_LEDGER_DIR` if set, otherwise `~/learn-ledger/` (create the directory if missing). Never write ledger files inside the working repository.
- **Filename**: `YYYY-MM-DD.md` (local date). If the file already exists for today, append a new session section under a `---` separator with timestamp and repo/project name.
- **Output format**: Always use the exact template below. Keep every field concise and factual — no praise, no filler, and never fabricate a `Learn` entry when the session was pure delegation.

## Workflow

### Step 1 — Gather session evidence

Before writing anything, inspect what actually happened in this session:
- Review the conversation decisions and user choices.
- If inside a Git repository, inspect `git status` and `git diff --stat` (or recent session commits) to ground `Ship` and `Accepted without deep review` in actual files.
- If a `verify-diff` report or an `autopilot` landing report (`LANDED` / `HOLD`, carrying the same four-block verification) appears in the conversation, use its `Human Verify` targets, `MISSING` and `NEEDS ACCEPTANCE` rows as candidates for `Accepted without deep review`.
- Check what the user actually accepted. A pending HOLD, open acceptance item or unanswered question is not acceptance.

### Step 2 — Present the uniform report

Output this exact structure in chat:

```markdown
## Learn Ledger · YYYY-MM-DD HH:MM · <repo-or-topic>

- **Ship**: <1 line on what was closed or produced>
- **Learn**: <1 line on a new mental model, trade-off, or prediction mismatch | "None — delegation only">

### Judgment & Cognitive Debt
- **Decided by you**: <user decisions only or None>
- **Delegated**: <agent choices, scope and stated reasons or None>
- **Accepted without deep review**: <1–2 areas accepted on trust or passing tests without reading internals | "None">

### Calibration Check
> <1 focused question asking the user to state in 1 line how the key unreviewed/core flow works or where it can break>
```

Separate two accepted areas with `;`. Omit `;`, `·` and `|` inside area names. Use short labels such as `HC-2 retries; charge check`.
Never count a delegated choice as a user decision.

### Step 3 — Wait for Calibration Check

End the initial report with the calibration question. Wait for the answer. Handle storage only in Step 4.
- Check the answer against these three explicit triggers:
  1. **Mismatch**: the user's explanation conflicts with the actual code or `git diff` behavior.
  2. **Explicit gap**: the user answers that they do not know, skipped reading it, or are unsure.
  3. **Multi-layer complexity (on request)**: the unreviewed change spans 3+ modules/layers and the user asks to inspect it visually.
- When any of (1)–(3) triggers:
  - Explain the exact gap concisely first.
  - If [`archify`](https://github.com/tt-a1i/archify) is installed, offer a dataflow or sequence diagram of that area. Run it only with the user's consent.
  - If unavailable or declined, continue the text review and save as usual.

### Step 4 — Save after calibration

After the user answers, resolve the personal daily path. If the setting cannot be read, show both
`$LEARN_LEDGER_DIR/YYYY-MM-DD.md` if set and `~/learn-ledger/YYYY-MM-DD.md` if unset.
Ask for the directory before saving. Never assume a denied read means the variable is unset.
Append the answer and any gap note. Report the path after a successful write.
If writing fails or is unavailable, report NOT SAVED, the path or conditional paths and the reason.

## Optional setup — Archify

Only on an explicit installation request, install just `archify` for the current user's Claude Code and Codex. These commands require Node.js 22.20.0+, npx and Git. Verify that the diagnostic reports `Archify is ready.`

```bash
npx --yes skills@1.12.2 add tt-a1i/archify --skill archify --agent claude-code codex --global --yes
node "$HOME/.agents/skills/archify/bin/archify.mjs" doctor
```
