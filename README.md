# no-surrender

Skills against **Cognitive Surrender** — keep engineering judgment in your own hands.

Cognitive *offloading* hands the AI the *how* while you keep the *what*: you still judge the result and intervene when it is wrong. Cognitive *surrender* is when the AI's output quietly becomes your own, with no independent view to check it against. Addy Osmani's essay [Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) names the pattern and ties it to **comprehension debt**: every decision you accept without forming your own view is a small loan against your understanding of the system, and the interest compounds.

This repo collects small, sharp skills that make the agent push back against that surrender instead of feeding it.

## Pipeline

The skills are built around a spec-driven coding pipeline. They pair naturally with Matt Pocock's [`to-spec`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-spec) / [`to-tickets`](https://github.com/mattpocock/skills/tree/main/skills/engineering/to-tickets) / [`implement-spec`](https://github.com/mattpocock/skills/tree/main/skills/engineering/implement-spec), but none of them depends on those skills being installed.

```text
grill-back  →  to-spec / to-tickets  →  spec-guard  →  implement-spec  →  verify-diff  →  learn-ledger
 (design)        (spec + tickets)       1-min gate       (build)        evidence gate      (close)

no-surrender Output Style (Claude Code) — applies to every coding reply
```

| Stage | Skill | What it guards | Invoke |
| --- | --- | --- | --- |
| Design | [`grill-back`](#grill-back) | Decisions stay the user's: no recommended answers, anti-rubberstamp brake, explain-back, fixed `Hard Constraints` block | `/grill-back` · `$grill-back` |
| Spec docs | `to-spec` / `to-tickets` *(optional, external)* | Turns the agreed decisions into a spec and tracer-bullet tickets, sketching the test seams first | `/to-spec`, `/to-tickets` |
| Before build | [`spec-guard`](#spec-guard) | **Loss only**: `Ordering` / `Negative` / `Numeric` constraints, agreed test seams, and scope creep against the spec and tickets | `/spec-guard` · `$spec-guard` |
| Build | `implement-spec` *(optional, external)* | Implements the tickets on an integration branch; ends with its own `code-review` pass | `/implement-spec` |
| After build | [`verify-diff`](#verify-diff) | **Evidence**: a fresh read-only reviewer that didn't write the code maps every requirement to `test file:line` plus the real run output | `/verify-diff` · `$verify-diff` |
| Close | [`learn-ledger`](#learn-ledger) | Ship vs. Learn and cognitive debt, appended to `~/learn-ledger/YYYY-MM-DD.md` | `/learn-ledger` · `$learn-ledger` |
| Every reply | [`no-surrender`](#output-styles-claude-code) *(Output Style)* | Trade-offs, root cause first, Verify target, mental model | `/output-style no-surrender` |

## Skills

### `grill-back`

A design interview that refuses to answer for you.

`grill-back` keeps the good bones of Matt Pocock's [`grilling`](https://github.com/mattpocock/skills) — a design tree, frontier rounds, and a strict split between facts (the agent looks them up) and decisions (the user makes them) — and rebuilds the parts that make nodding along easy:

1. **Pre-grill thesis** — before any question, the user writes three lines: the invariant, the riskiest failure point, and the current direction. The anchor comes from the user first, so the agent's questions cannot set it.
2. **No-surrender frontier rounds** — each question gives only the conflict and trade-off. No `➡️` recommended answer, no wording that lets a "yes" accept an option. The user answers in their own sentence.
3. **Anti-rubberstamp brake** — two or more reasonless short assents in a row ("ok", "좋아", "ㅇㅇ", "whatever") or a side picked without a reason pauses the interview: the agent presents the worst case where that choice breaks (or the strength of the rejected alternative) and asks for confirmation.
4. **Explain-back & commit** — when the frontier is empty, the agent tables the decisions and rejected alternatives, then prints the fixed **`Hard Constraints (Non-negotiables)`** block — `Ordering`, `Negative` (`MUST NOT`), `Numeric / Bounds` — taken only from what the session settled (or `None`), and asks the user to put the riskiest assumption or the core flow in their own words.
5. **Document & commit** — in a code repository, agreed project terms go into `GLOSSARY.md` and hard-to-reverse, surprising, real-trade-off decisions go into `docs/adr/`. Uses `domain-modeling` if it is installed; works standalone without it. Non-code sessions write nothing.

The `Hard Constraints` block is the hand-off anchor: `to-spec` and `to-tickets` tend to soften ordering guarantees, negative requirements, and numeric defaults into weaker prose. `spec-guard` later checks those exact lines against the generated spec and tickets.

#### `grill-back` vs `grilling` / `grill-me`

| | `grilling` / `grill-me` (mattpocock/skills) | `grill-back` |
| --- | --- | --- |
| Process | Design tree, frontier rounds | Same |
| Facts vs decisions | Agent looks up facts; user decides | Same |
| Recommended answer | `➡️` recommended answer on every question | **None** — conflict and trade-off only |
| Question wording | Written so "yes" accepts the recommendation | Never yes-acceptable; user answers in a sentence |
| Anchoring guard | — | Phase 0 pre-grill thesis written by the user |
| Rubber-stamping | Warned about in the docs, not enforced | Phase 2 brake: worst case or strength of the rejected alternative |
| Session close | Wait for the user's confirmation | Decision table + `Hard Constraints (Non-negotiables)` block + explain-back in the user's own words |
| Docs at the end | Separate `grill-with-docs` → `domain-modeling` | Built in: `GLOSSARY.md` + `docs/adr/`, standalone fallback |

### `spec-guard`

A one-minute loss gate between the spec and implementation.

Run it right after `/to-spec` and `/to-tickets`, before `/implement-spec`. It never interviews, never redesigns, and never comments on style — it checks **only for loss**:

1. **Constraint survival** — every `Ordering`, `Negative`, and `Numeric / Bounds` item appears in a ticket's acceptance criteria as a testable statement. Flagged as `MISSING` (absent) or `BLURRED` (softened beyond testability, e.g. "retry ≤ 5, then DLQ" → "handle failures gracefully").
2. **Seam survival** — the test seam(s) agreed in the spec are reflected in the tickets (each ticket names the seam its tests attach to; nobody is told to test internals or bypass the seam), and no unagreed seam appears.
3. **Scope creep** — anything in the spec or tickets that was not in the source conversation or plan (a new feature, module, default, or refactor nobody asked for).

Output:

- Nothing lost → one line: **`PASS — ready for /implement-spec`**
- Something lost → a short `HOLD` table (check · constraint verbatim · state · where/evidence) and **stop**.

Grounded in Anthropic's **sprint contract** (agree what "done" looks like, in verifiable terms, before code is written — from [Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps)), `to-spec`'s **seams-before-prose** principle, and the known lossy hand-off tracked in [mattpocock/skills#341](https://github.com/mattpocock/skills/issues/341).

### `verify-diff`

A post-implementation evidence gate. Run it after `/implement-spec` finishes, or right before merging the integration branch / PR.

It does not write code, does not repeat the general `code-review` that `implement-spec` already runs, and does not judge style (`Skip style`). Instead:

1. **Fix the target and gather real evidence** — the integration branch diff (`<base>...HEAD` or the PR diff), the spec/tickets, and the **actual test command plus its key output lines**. "All tests pass" as a sentence is never accepted as evidence.
2. **A fresh, read-only reviewer** that did not write the code — a subagent limited to `Read, Grep, Glob` in Claude Code, or a new read-only subagent in Codex — compares the diff, the test files, and the spec. (If the environment has no subagents, the same pass runs read-only in the main session and says so.)
3. **Fixed four-block output**:

| Block | Content |
| --- | --- |
| **1. Spec ↔ Evidence** | Every `Hard Constraint` / requirement → `test file:line` + run result. No test, mock-only coverage, or prose-only claim → `MISSING` (manual command proof is allowed and marked `MANUAL`) |
| **2. Unrequested Assumptions** | Defaults, fallbacks, bypasses, or modules the spec never asked for — where the implementer quietly decided for the user |
| **3. Seam & Boundary Check** | Deviation from the agreed test seams, or module/state ownership changed outside the spec |
| **4. Human Verify (1–2 targets)** | The one or two `file:line` spots the user should look at by eye — the riskiest assumption or the thinnest evidence. These targets and every `MISSING` row are candidates for `Accepted without deep review` in `learn-ledger` |

Grounded in Claude Code's official [best practices](https://code.claude.com/docs/en/best-practices) (a fresh read-only reviewer that didn't write the code, against `SPEC.md`, "report gaps that affect correctness and skip style", and ask for the command and its output as evidence) and Anthropic's **generator / evaluator separation** from the harness design article.

### `learn-ledger`

An end-of-session learning and cognitive-debt check based on Addy Osmani's **Ship vs. Learn** principle ("Two metrics, not one").

- Prints a uniform report (`Ship`, `Learn`, `Decided by you`, `Accepted without deep review`, and a 1-line `Calibration Check`) without fabricating fake lessons on pure-delegation days.
- If a `verify-diff` report is in the conversation, its `Human Verify` targets and `MISSING` rows are picked up as candidates for `Accepted without deep review`.
- Waits for your 1-line calibration answer, then saves a daily Markdown log to `$LEARN_LEDGER_DIR/YYYY-MM-DD.md` (default `~/learn-ledger/YYYY-MM-DD.md`), keeping personal reflections out of project repositories.
- Optionally connects to [`archify`](https://github.com/tt-a1i/archify) on request when one of three explicit triggers fires (mismatch, explicit gap, or multi-layer complexity on request) — never automatically.

## Output Styles (Claude Code)

### `no-surrender`

A custom Claude Code output style (`output-styles/no-surrender.md`, with `keep-coding-instructions: true`) that keeps the default coding workflow intact while embedding Addy Osmani's anti-surrender habits into everyday responses:

- **Trade-off visibility**: surfaces the rejected alternative and failure condition on design choices.
- **Root cause before patch**: explains why a bug happened (and compares against the user's hypothesis) before jumping to the fix.
- **Verify target over rubber-stamping**: highlights one concrete assumption or edge case to check by eye after edits.
- **Mental model first**: briefly explains unfamiliar libraries or abstractions before dumping code.
- **Never silently absorb ambiguity**: surfaces an unresolved constraint (concurrency, ordering, error recovery, ownership) instead of quietly picking a default.

> **Note**: Output styles are a Claude Code feature (OpenAI Codex does not have an Output Styles directory). Output styles apply to the main conversation only, not to subagents, so the style adds no overhead to an automatic `implement-spec` run.

## Install

With the `skills` CLI (installs into Claude Code, Codex, and other supported agents):

```bash
npx skills add FRONT-JB/no-surrender
```

Or copy manually into your agent's skills directory (Claude Code reads `.claude/skills/`, Codex reads `.agents/skills/`):

```bash
# Claude Code (project) — use ~/.claude/skills for personal
for s in grill-back spec-guard verify-diff learn-ledger; do
  mkdir -p ".claude/skills/$s"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".claude/skills/$s/SKILL.md"
done

# OpenAI Codex (project) — use ~/.agents/skills for personal
for s in grill-back spec-guard verify-diff learn-ledger; do
  mkdir -p ".agents/skills/$s/agents"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".agents/skills/$s/SKILL.md"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/agents/openai.yaml" \
    -o ".agents/skills/$s/agents/openai.yaml"
done
```

If you use both Claude Code and Codex in the same repository, keep the skill in one directory and symlink the other (both agents follow symlinked skill folders).

Explicit invocation only in both agents:
- **Claude Code**: enforced via `disable-model-invocation: true` in each `SKILL.md` — invoke with `/grill-back`, `/spec-guard`, `/verify-diff`, `/learn-ledger`.
- **OpenAI Codex**: enforced via `policy.allow_implicit_invocation: false` in each `agents/openai.yaml` — invoke with `$grill-back`, `$spec-guard`, `$verify-diff`, `$learn-ledger` (or via `/skills`).

### Output Style (Claude Code)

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

The user answers by number or in a sentence. The agent recomputes the frontier, asks the next round, and repeats until the tree is exhausted — then the decision table, the `Hard Constraints (Non-negotiables)` block, the explain-back, and the document step close the session.

Around the rest of the pipeline (Claude Code syntax; use the `$` prefix in Codex):

```
/to-spec  →  /to-tickets  →  /spec-guard  →  /implement-spec  →  /verify-diff  →  /learn-ledger
```

## Evals

Behavioral test cases and binary LLM-as-a-Judge rubrics live under `evals/` — one file per skill plus the output style:

| File | Covers |
| --- | --- |
| `evals/grill-back.json` | Phase 0 anchoring guard, skip-when-provided, no recommendation / no yes-wording, anti-rubberstamp brake, explain-back gate |
| `evals/spec-guard.json` | Clean single-line `PASS`, `MISSING` / `BLURRED` constraints, scope creep and seam deviation, honesty when interview context is absent |
| `evals/verify-diff.json` | Fresh read-only reviewer + real command output evidence, four-block output with `MISSING` / assumptions / seams / `Human Verify`, skip style and no edits |
| `evals/learn-ledger.json` | Exact template + honest "None — delegation only", personal path outside the repo |
| `evals/output-style.json` | Root cause before patch, trade-off exposure, Why + Verify after edits |

## Credits

- [Addy Osmani — Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) (May 2026), drawing on Steven Shaw & Gideon Nave, *Thinking - Fast, Slow, and Artificial: How AI is Reshaping Human Reasoning and the Rise of Cognitive Surrender* (Wharton School, UPenn).
- [Addy Osmani — Don't Outsource the Learning](https://addyosmani.com/blog/dont-outsource-learning/) (May 2026).
- [Matt Pocock — `grilling` / `grill-me` / `grill-with-docs` / `to-spec` / `to-tickets` / `implement-spec`](https://github.com/mattpocock/skills) for the design-tree, frontier-round structure, the facts/decisions split, the seams-before-prose principle, and the known constraints-loss hand-off (issue #341).
- [Anthropic — Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) (March 2026) for the sprint contract and the generator / evaluator separation.
- [Claude Code — Best practices](https://code.claude.com/docs/en/best-practices) for the fresh read-only subagent review against the spec, `skip style`, and requiring the command + output as evidence.
