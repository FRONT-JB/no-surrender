# no-surrender

Skills against **Cognitive Surrender** — keep engineering judgment in your own hands.

Cognitive *offloading* hands the AI the *how* while you keep the *what*: you still judge the result and intervene when it is wrong. Cognitive *surrender* is when the AI's output quietly becomes your own, with no independent view to check it against. Addy Osmani's essay [Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) names the pattern and ties it to **comprehension debt**: every decision you accept without forming your own view is a small loan against your understanding of the system, and the interest compounds.

This repo collects small, sharp skills that make the agent push back against that surrender instead of feeding it.

## Skills

### `grill-back`

A design interview that refuses to answer for you.

`grill-back` keeps the good bones of Matt Pocock's [`grilling`](https://github.com/mattpocock/skills) — a design tree, frontier rounds, and a strict split between facts (the agent looks them up) and decisions (the user makes them) — and rebuilds the parts that make nodding along easy:

1. **Pre-grill thesis** — before any question, the user writes three lines: the invariant, the riskiest failure point, and the current direction. The anchor comes from the user first, so the agent's questions cannot set it.
2. **No-surrender frontier rounds** — each question gives only the conflict and trade-off. No `➡️` recommended answer, no wording that lets a "yes" accept an option. The user answers in their own sentence.
3. **Anti-rubberstamp brake** — two or more reasonless short assents in a row ("ok", "좋아", "ㅇㅇ", "whatever") or a side picked without a reason pauses the interview: the agent presents the worst case where that choice breaks (or the strength of the rejected alternative) and asks for confirmation.
4. **Explain-back & commit** — when the frontier is empty, the agent tables the decisions and rejected alternatives, then asks the user to put the riskiest assumption or the core flow in their own words.
5. **Document & commit** — in a code repository, agreed project terms go into `GLOSSARY.md` and hard-to-reverse, surprising, real-trade-off decisions go into `docs/adr/`. Uses `domain-modeling` if it is installed; works standalone without it. Non-code sessions write nothing.

### `grill-back` vs `grilling` / `grill-me`

| | `grilling` / `grill-me` (mattpocock/skills) | `grill-back` |
| --- | --- | --- |
| Process | Design tree, frontier rounds | Same |
| Facts vs decisions | Agent looks up facts; user decides | Same |
| Recommended answer | `➡️` recommended answer on every question | **None** — conflict and trade-off only |
| Question wording | Written so "yes" accepts the recommendation | Never yes-acceptable; user answers in a sentence |
| Anchoring guard | — | Phase 0 pre-grill thesis written by the user |
| Rubber-stamping | Warned about in the docs, not enforced | Phase 2 brake: worst case or strength of the rejected alternative |
| Session close | Wait for the user's confirmation | Decision table + explain-back in the user's own words |
| Docs at the end | Separate `grill-with-docs` → `domain-modeling` | Built in: `GLOSSARY.md` + `docs/adr/`, standalone fallback |

## Install

With the `skills` CLI (installs into Claude Code, Codex, and other supported agents):

```bash
npx skills add FRONT-JB/no-surrender
```

Or copy manually into your agent's skills directory (Claude Code reads `.claude/skills/`, Codex reads `.agents/skills/`):

```bash
# Claude Code (project) — use ~/.claude/skills/grill-back for personal
mkdir -p .claude/skills/grill-back
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/grill-back/SKILL.md \
  -o .claude/skills/grill-back/SKILL.md

# OpenAI Codex (project) — use ~/.agents/skills/grill-back for personal
mkdir -p .agents/skills/grill-back/agents
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/grill-back/SKILL.md \
  -o .agents/skills/grill-back/SKILL.md
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/grill-back/agents/openai.yaml \
  -o .agents/skills/grill-back/agents/openai.yaml
```

If you use both Claude Code and Codex in the same repository, keep the skill in one directory and symlink the other (both agents follow symlinked skill folders).

Explicit invocation only in both agents:
- **Claude Code**: enforced via `disable-model-invocation: true` in `SKILL.md` — invoke with `/grill-back`.
- **OpenAI Codex**: enforced via `policy.allow_implicit_invocation: false` in `agents/openai.yaml` — invoke with `$grill-back` (or `/skills`).

## Usage

```
# Claude Code
/grill-back I want a webhook retry queue for the billing service.

# OpenAI Codex
$grill-back I want a webhook retry queue for the billing service.
```

The agent opens with Phase 0:

> Before I ask anything, give me three lines:
> 1. What must never break? (invariant)
> 2. Where is it most likely to fail? (riskiest failure point)
> 3. Which direction are you leaning right now? (one line)

If the invocation message already states all three, the agent skips straight to the first round.

A round gives conflict and trade-off only — no recommendation:

```
❓ **Q1 - Retry durability**: Retries can live in Postgres with the invoice row, or in a separate queue service. Postgres gives one transaction but ties retry load to the primary; a separate queue absorbs load but adds a second failure domain.

❓ **Q2 - Duplicate delivery**: The billing endpoint may receive the same event twice. Idempotency keys on the receiver make duplicates harmless but require a shared store; at-least-once without keys keeps the receiver simple but pushes reconciliation onto support.
```

The user answers by number or in a sentence. The agent recomputes the frontier, asks the next round, and repeats until the tree is exhausted — then the explain-back and the document step close the session.

## Credits

- [Addy Osmani — Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) (May 2026), drawing on Steven Shaw & Gideon Nave, *Thinking - Fast, Slow, and Artificial: How AI is Reshaping Human Reasoning and the Rise of Cognitive Surrender* (Wharton School, UPenn).
- [Addy Osmani — Don't Outsource the Learning](https://addyosmani.com/blog/dont-outsource-learning/) (May 2026).
- [Matt Pocock — `grilling` / `grill-me` / `grill-with-docs`](https://github.com/mattpocock/skills) for the design-tree, frontier-round structure and the facts/decisions split.

### `learn-ledger`

An end-of-session learning and cognitive-debt check based on Addy Osmani's **Ship vs. Learn** principle ("Two metrics, not one").

- Prints a uniform report (`Ship`, `Learn`, `Decided by you`, `Accepted without deep review`, and a 1-line `Calibration Check`) without fabricating fake lessons on pure-delegation days.
- Waits for your 1-line calibration answer, then saves a daily Markdown log to `$LEARN_LEDGER_DIR/YYYY-MM-DD.md` (default `~/learn-ledger/YYYY-MM-DD.md`), keeping personal reflections out of project repositories.
- Works on both Claude Code (`/learn-ledger`, `.claude/skills/learn-ledger/`) and OpenAI Codex (`$learn-ledger`, `.agents/skills/learn-ledger/`, with `agents/openai.yaml`).
- Optionally connects to [`archify`](https://github.com/tt-a1i/archify) on request when you want a visual diagram of an unreviewed area.

## Evals

Behavioral test cases and binary LLM-as-a-Judge rubrics live under `evals/` (`grill-back.json`, `learn-ledger.json`, `output-style.json`).

## Output Styles (Claude Code)

### `no-surrender`

A custom Claude Code output style (`output-styles/no-surrender.md`, with `keep-coding-instructions: true`) that keeps the default coding workflow intact while embedding Addy Osmani's anti-surrender habits into everyday responses:

- **Trade-off visibility**: surfaces the rejected alternative and failure condition on design choices.
- **Root cause before patch**: explains why a bug happened (and compares against the user's hypothesis) before jumping to the fix.
- **Verify target over rubber-stamping**: highlights one concrete assumption or edge case to check by eye after edits.
- **Mental model first**: briefly explains unfamiliar libraries or abstractions before dumping code.

> **Note**: Output styles are a Claude Code feature (OpenAI Codex does not have an Output Styles directory).

#### Install (Claude Code)

```bash
# Project-level (or ~/.claude/output-styles for personal)
mkdir -p .claude/output-styles
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/output-styles/no-surrender.md \
  -o .claude/output-styles/no-surrender.md
```

Then switch inside Claude Code (restart Claude Code if you added the file mid-session):

```
/output-style no-surrender
```
