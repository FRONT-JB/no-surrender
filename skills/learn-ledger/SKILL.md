---
name: learn-ledger
description: End-of-session learning and cognitive-debt check based on Addy Osmani's Ship-vs-Learn principle. Produces a uniform retro report, runs a 1-line calibration check, and appends daily entries to ~/learn-ledger/YYYY-MM-DD.md. Invoke explicitly ("/learn-ledger", "$learn-ledger").
disable-model-invocation: true
---

# Learn Ledger

Close a coding session by measuring **Learn** alongside **Ship** and logging cognitive-debt candidates into a personal daily ledger (`~/learn-ledger/YYYY-MM-DD.md`), outside any project repo.

## Storage & format

- **Directory**: `$LEARN_LEDGER_DIR` if set, otherwise `~/learn-ledger/` (create the directory if missing). If you cannot read the variable (for example, the command is denied), ask the user for the directory before saving; do not assume it is unset. Never write ledger files inside the working repository.
- **Filename**: `YYYY-MM-DD.md` (local date). If the file already exists for today, append a new session section under a `---` separator with timestamp and repo/project name.
- **Output format**: Always use the exact template below. Keep every field concise and factual — no praise, no filler, and never fabricate a `Learn` entry when the session was pure delegation.

## Workflow

### Step 1 — Gather session evidence

Before writing anything, inspect what actually happened in this session:
- Review the conversation decisions and user choices.
- If inside a Git repository, inspect `git status` and `git diff --stat` (or recent session commits) to ground `Ship` and `Accepted without deep review` in actual files.
- If a `verify-diff` report or an `autopilot` landing report (`LANDED` / `HOLD`, carrying the same four-block verification) appears in the conversation, use its `Human Verify` targets and its `MISSING` and `NEEDS ACCEPTANCE` rows as candidates for `Accepted without deep review`.

### Step 2 — Present the uniform report

Output this exact structure in chat:

```markdown
## Learn Ledger · YYYY-MM-DD HH:MM · <repo-or-topic>

- **Ship**: <1 line on what was closed or produced>
- **Learn**: <1 line on a new mental model, trade-off, or prediction mismatch | "None — delegation only">

### Judgment & Cognitive Debt
- **Decided by you**: <1–2 concrete design or trade-off decisions the user made>
- **Accepted without deep review**: <1–2 areas accepted on trust or passing tests without reading internals | "None">

### Calibration Check
> <1 focused question asking the user to state in 1 line how the key unreviewed/core flow works or where it can break>
```

### Step 3 — Wait for Calibration Check

Wait for the user's 1-line answer before saving.
- Check the answer against these three explicit triggers:
  1. **Mismatch**: the user's explanation conflicts with the actual code or `git diff` behavior.
  2. **Explicit gap**: the user answers that they do not know, skipped reading it, or are unsure.
  3. **Multi-layer complexity (on request)**: the unreviewed change spans 3+ modules/layers and the user asks to inspect it visually.
- When any of (1)–(3) triggers:
  - Explain the exact gap concisely first.
  - If the `archify` skill is installed in the environment, offer to generate a targeted dataflow/sequence diagram for that specific area (never auto-run `archify` on every session, and never run it unless the user agrees).

### Step 4 — Write to `~/learn-ledger/YYYY-MM-DD.md`

Append the finalized entry (including the user's Calibration Check answer and any gap note) to `$LEARN_LEDGER_DIR/YYYY-MM-DD.md` (default `~/learn-ledger/YYYY-MM-DD.md`), then show the saved file path.
