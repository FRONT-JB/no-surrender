# no-surrender

Skills against **Cognitive Surrender** — keep engineering judgment in your own hands.

Cognitive *offloading* hands the AI the *how* while you keep the *what*: you still judge the result and intervene when it is wrong. Cognitive *surrender* is when the AI's output quietly becomes your own, with no independent view to check it against. Addy Osmani's essay [Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) names the pattern and ties it to **comprehension debt**: every decision you accept without forming your own view is a small loan against your understanding of the system, and the interest compounds.

This repo is a **complete, self-contained alternative to [`mattpocock/skills`](https://github.com/mattpocock/skills)**, built against cognitive surrender. The whole spec-driven pipeline runs on these skills alone — no external skill, issue tracker, or plugin is required. It keeps the strongest ideas (design trees, frontier rounds, seams-before-prose, tracer-bullet tickets) and rebuilds the weak points: recommended answers in the interview, constraints softened on the way into the spec, loss at the hand-off, and the agent grading its own work.

## Pipeline

```text
grill-back  →  flight-plan  →  waypoints  →  autopilot  →  learn-ledger
 (design)        (spec)          (graph)    (build + landing gate)   (close)

verify-diff — standalone evidence gate; the same four blocks run inside autopilot's landing step
no-surrender Output Style (Claude Code) — applies to every coding reply
```

| Stage | Skill | What it guards | Invoke |
| --- | --- | --- | --- |
| Design | [`grill-back`](#grill-back) | Decisions stay the user's: pre-grill thesis, no recommended answers, anti-rubberstamp brake, explain-back, fixed `Hard Constraints` block | `/grill-back` · `$grill-back` |
| Spec | [`flight-plan`](#flight-plan) | No re-interview; seams proposed and confirmed before prose; `Hard Constraints` locked verbatim; 10-second loss self-check | `/flight-plan` · `$flight-plan` |
| Graph | [`waypoints`](#waypoints) | Dependency graph (`Blocked by`), `Target Seam`, verbatim `Inherited Hard Constraints`, testable ACs, coverage check | `/waypoints` · `$waypoints` |
| Build + land | [`autopilot`](#autopilot) | Parallel fresh implementers on an integration branch, TDD at the seam, then the four-block landing verification by a fresh read-only evaluator | `/autopilot` · `$autopilot` |
| Evidence gate | [`verify-diff`](#verify-diff) | Standalone: fresh read-only reviewer maps every requirement to `test file:line` + real run output | `/verify-diff` · `$verify-diff` |
| Close | [`learn-ledger`](#learn-ledger) | Ship vs. Learn and cognitive debt, appended to `~/learn-ledger/YYYY-MM-DD.md` | `/learn-ledger` · `$learn-ledger` |
| Every reply | [`no-surrender`](#output-styles-claude-code) *(Output Style)* | Trade-offs, root cause first, Verify target, mental model | `/output-style no-surrender` |

### What replaced what

| mattpocock/skills | no-surrender | What changed |
| --- | --- | --- |
| `grilling` / `grill-me` | `grill-back` | No `➡️` recommended answers, Phase 0 anchoring guard, anti-rubberstamp brake, fixed `Hard Constraints` block, built-in glossary/ADR |
| `to-spec` (+ `grill-with-docs`) | `flight-plan` | One local file, no tracker needed; test seams confirmed before prose; `Hard Constraints (verbatim)` is a first-class section; 10-second loss check |
| `to-tickets` | `waypoints` | `Blocked by` dependency graph; every ticket names its `Target Seam` and copies `Inherited Hard Constraints` verbatim; coverage report proves no constraint is orphaned |
| `implement-spec` (+ its `code-review`) | `autopilot` | Ready-frontier parallel implementers in fresh worktrees; TDD first at the seam; ends with a fresh read-only evaluator running the four-block landing verification (`Skip style`) |
| `spec-guard` (stopgap) | *(removed)* | Loss is prevented at the source by `flight-plan` and `waypoints`, so there is no separate gate to run |
| `verify-diff` | `verify-diff` | Same gate, now also embedded verbatim as `autopilot`'s landing step; `learn-ledger` consumes its `Human Verify` / `MISSING` rows |

### State it writes

```text
.no-surrender/
  specs/<slug>.md                          ← flight-plan
  waypoints/<spec-slug>/WP-01-<slug>.md   ← waypoints (WP-NN, dependency order)
```

GitHub Issues can be used instead of local files only when the user explicitly asks for the tracker.

## Skills

### `grill-back`

A design interview that refuses to answer for you.

`grill-back` keeps the good bones of Matt Pocock's [`grilling`](https://github.com/mattpocock/skills) — a design tree, frontier rounds, and a strict split between facts (the agent looks them up) and decisions (the user makes them) — and rebuilds the parts that make nodding along easy:

1. **Pre-grill thesis** — before any question, the user writes three lines: the invariant, the riskiest failure point, and the current direction. The anchor comes from the user first, so the agent's questions cannot set it.
2. **No-surrender frontier rounds** — each question gives only the conflict and trade-off. No `➡️` recommended answer, no wording that lets a "yes" accept an option. The user answers in their own sentence.
3. **Anti-rubberstamp brake** — two or more reasonless short assents in a row ("ok", "좋아", "ㅇㅇ", "whatever") or a side picked without a reason pauses the interview: the agent presents the worst case where that choice breaks (or the strength of the rejected alternative) and asks for confirmation.
4. **Explain-back & commit** — when the frontier is empty, the agent tables the decisions and rejected alternatives, then prints the fixed **`Hard Constraints (Non-negotiables)`** block — `Ordering`, `Negative` (`MUST NOT`), `Numeric / Bounds` — taken only from what the session settled (or `None`), and asks the user to put the riskiest assumption or the core flow in their own words.
5. **Document & commit** — in a code repository, agreed project terms go into `GLOSSARY.md` and hard-to-reverse, surprising, real-trade-off decisions go into `docs/adr/`. Uses `domain-modeling` if it is installed; works standalone without it. Non-code sessions write nothing.

The `Hard Constraints` block is the hand-off anchor: `flight-plan` locks those exact lines verbatim into the spec, `waypoints` carries them verbatim into the waypoints that own them, and `autopilot`'s landing verification proves each one. At session close, `grill-back` points to `/flight-plan` as the next step.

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

### `flight-plan`

The self-contained replacement for `to-spec`: turns an agreed `grill-back` session (or the current design discussion) plus the repo's `GLOSSARY.md` and `docs/adr/` into a spec at `.no-surrender/specs/<slug>.md` — **no issue tracker required**.

Why it exists: `to-spec`-style hand-offs had two holes — the interview could restart, and the precise answers (ordering, negative requirements, numeric bounds) got softened into weaker prose on the way from the conversation into the document. `flight-plan` fixes both:

- **No new interview** — settled decisions stay settled.
- **Seams before prose** — before writing anything, it proposes the test seam(s), highest-level existing seam first (e.g. an HTTP route over an internal class), and waits for the user's confirmation.
- **`Hard Constraints (verbatim)`** — a first-class section that copies the `grill-back` block character-for-character with stable `HC-*` IDs; nothing is merged or reworded.
- **Fixed sections** — `Problem & Goal`, `Hard Constraints (verbatim)`, `Test Seams`, `Implementation Decisions`, `Out of Scope`, `Acceptance Matrix`.
- **10-second loss check** — before saving: HC count matches the source, every HC has an Acceptance Matrix row, only confirmed seams are used, nothing is invented. The result is reported on one line.
- **Local by default** — writes the file; creates a GitHub Issue only if the user explicitly asks.

### `waypoints`

The self-contained replacement for `to-tickets`: turns a `flight-plan` spec into a **dependency-ordered task graph** of verifiable waypoints saved at `.no-surrender/waypoints/<spec-slug>/WP-NN-<slug>.md`.

Each waypoint carries four anchors:

| Field | Purpose |
| --- | --- |
| `Blocked by` | Explicit edge in the task graph (`None` for a root) — independent waypoints can run in parallel |
| `Target Seam` | The confirmed seam from the spec where this waypoint's tests attach — no internals, no bypass |
| `Inherited Hard Constraints` | The spec's constraint lines copied **verbatim** (with `HC-*` IDs) that this waypoint is responsible for |
| `Testable Acceptance Criteria` | Exact, observable conditions (numbers, errors, order) — vague prose like "handle failures gracefully" is a defect |

After decomposition it prints the graph and a **coverage check**: every spec `Hard Constraints` item mapped to at least one waypoint, every seam used, every Acceptance Matrix row covered, graph acyclic. An unmapped constraint is reported as `MISSING` and blocks the hand-off to `autopilot`.

### `autopilot`

The self-contained replacement for `implement-spec`: flies the `waypoints` graph to a verified landing without a human round-trip between waypoints.

1. **Preflight** — validates the graph and creates the integration branch `autopilot/<spec-slug>` from the recorded base commit (never works on the base branch).
2. **Ready-frontier build loop** — waypoints whose `Blocked by` are all merged are dispatched together to **fresh implementation subagents**, each on its own branch/worktree where the environment supports it (Claude Code subagent/worktree isolation, Codex subagents, or plain `git worktree add`). No subagent facility → sequential runs in fresh contexts, stated in the report. Every implementer writes the failing test first at its `Target Seam`, honors `Inherited Hard Constraints` verbatim, stays inside `Scope`, and returns changed files + the exact test command + key output lines. Finished waypoints merge into the integration branch, then their seam tests rerun before the frontier advances.
3. **Landing verification** — only when every waypoint is merged. `autopilot` runs `verify-diff`'s exact contract: gather the real test command and output on `<base>...HEAD`, then a **fresh read-only evaluator subagent** that wrote none of the code returns the fixed four blocks:
   1. **Spec ↔ Evidence** — every `Hard Constraint` first, then other requirements → `test file:line` + run result; no test, mock-only coverage, or prose-only claim → `MISSING`; manual command proof → `MANUAL`
   2. **Unrequested Assumptions** — defaults, fallbacks, bypasses, or modules the spec never asked for
   3. **Seam & Boundary Check** — deviation from the confirmed seams or module/state ownership
   4. **Human Verify (1–2 targets)** — the riskiest `file:line` spots; these and `MISSING` rows become `Accepted without deep review` candidates in `learn-ledger`
   
   `Skip style` throughout; the evaluator edits nothing.
4. **Gate** — any `MISSING` row or critical spec violation → `HOLD` (report the four blocks, name the responsible waypoint, leave the integration branch intact). All blocks clean → `LANDED` on the integration branch. No PR, push, or merge to base without the user asking.

Grounded in Claude Code's official [best practices](https://code.claude.com/docs/en/best-practices) (a fresh read-only reviewer that didn't write the code, against the spec, "report gaps that affect correctness and skip style", and ask for the command and its output as evidence) and Anthropic's **generator / evaluator separation** from the harness design article.

### `verify-diff`

A post-implementation evidence gate — the same four-block landing verification `autopilot` embeds, runnable standalone right before merging an integration branch or PR.

It does not write code, does not repeat a general code review, and does not judge style (`Skip style`). Instead:

1. **Fix the target and gather real evidence** — the integration branch diff (`<base>...HEAD` or the PR diff), the spec/waypoints, and the **actual test command plus its key output lines**. "All tests pass" as a sentence is never accepted as evidence.
2. **A fresh, read-only reviewer** that did not write the code — a subagent limited to `Read, Grep, Glob` in Claude Code, or a new read-only subagent in Codex — compares the diff, the test files, and the spec. (If the environment has no subagents, the same pass runs read-only in the main session and says so.)
3. **Fixed four-block output** (`Spec ↔ Evidence`, `Unrequested Assumptions`, `Seam & Boundary Check`, `Human Verify (1–2 targets)`), identical to `autopilot`'s Phase 2 table.

Grounded in Claude Code's official [best practices](https://code.claude.com/docs/en/best-practices) and Anthropic's **generator / evaluator separation** from the harness design article.

### `learn-ledger`

An end-of-session learning and cognitive-debt check based on Addy Osmani's **Ship vs. Learn** principle ("Two metrics, not one").

- Prints a uniform report (`Ship`, `Learn`, `Decided by you`, `Accepted without deep review`, and a 1-line `Calibration Check`) without fabricating fake lessons on pure-delegation days.
- If a `verify-diff` report or an `autopilot` landing report (`LANDED` / `HOLD` with the four blocks) is in the conversation, its `Human Verify` targets and `MISSING` rows are picked up as candidates for `Accepted without deep review`.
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

> **Note**: Output styles are a Claude Code feature (OpenAI Codex does not have an Output Styles directory). Output styles apply to the main conversation only, not to subagents, so the style adds no overhead to an `autopilot` run.

## Install

With the `skills` CLI (installs into Claude Code, Codex, and other supported agents):

```bash
npx skills add FRONT-JB/no-surrender
```

Or copy manually into your agent's skills directory (Claude Code reads `.claude/skills/`, Codex reads `.agents/skills/`):

```bash
# Claude Code (project) — use ~/.claude/skills for personal
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger; do
  mkdir -p ".claude/skills/$s"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".claude/skills/$s/SKILL.md"
done

# OpenAI Codex (project) — use ~/.agents/skills for personal
for s in grill-back flight-plan waypoints autopilot verify-diff learn-ledger; do
  mkdir -p ".agents/skills/$s/agents"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/SKILL.md" \
    -o ".agents/skills/$s/SKILL.md"
  curl -fsSL "https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/skills/$s/agents/openai.yaml" \
    -o ".agents/skills/$s/agents/openai.yaml"
done
```

If you use both Claude Code and Codex in the same repository, keep the skill in one directory and symlink the other (both agents follow symlinked skill folders).

Explicit invocation only in both agents:
- **Claude Code**: enforced via `disable-model-invocation: true` in each `SKILL.md` — invoke with `/grill-back`, `/flight-plan`, `/waypoints`, `/autopilot`, `/verify-diff`, `/learn-ledger`.
- **OpenAI Codex**: enforced via `policy.allow_implicit_invocation: false` in each `agents/openai.yaml` — invoke with `$grill-back`, `$flight-plan`, `$waypoints`, `$autopilot`, `$verify-diff`, `$learn-ledger` (or via `/skills`).

### Output Style (Claude Code)

```bash
# Project-level (or ~/.claude/output-styles for personal)
mkdir -p .claude/output-styles
curl -fsSL https://raw.githubusercontent.com/FRONT-JB/no-surrender/main/output-styles/no-surrender.md \
  -o .claude/output-styles/no-surrender.md
```

Then switch inside Claude Code (restart Claude Code if you added the file mid-session):

```text
/output-style no-surrender
```

## Usage

```text
# Claude Code
/grill-back I want a webhook retry queue for the billing service.
/flight-plan          →  /waypoints  →  /autopilot  →  /learn-ledger

# OpenAI Codex
$grill-back I want a webhook retry queue for the billing service.
$flight-plan          →  $waypoints  →  $autopilot  →  $learn-ledger
```

`grill-back` opens with Phase 0:

> Before I ask anything, give me three lines:
> 1. What must never break? (invariant)
> 2. Where is it most likely to fail? (riskiest failure point)
> 3. Which direction are you leaning right now? (one line)

If the invocation message already states all three, the agent skips straight to the first round.

A round gives conflict and trade-off only — no recommendation:

```text
❓ **Q1 - Retry durability**: Retries can live in Postgres with the invoice row, or in a separate queue service. Postgres gives one transaction but ties retry load to the primary; a separate queue absorbs load but adds a second failure domain.

❓ **Q2 - Duplicate delivery**: The billing endpoint may receive the same event twice. Idempotency keys on the receiver make duplicates harmless but require a shared store; at-least-once without keys keeps the receiver simple but pushes reconciliation onto support.
```

The user answers by number or in a sentence. The agent recomputes the frontier, asks the next round, and repeats until the tree is exhausted — then the decision table, the `Hard Constraints (Non-negotiables)` block, the explain-back, and the document step close the session.

Then the spec pipeline takes over:

```text
/flight-plan                                             # spec at .no-surrender/specs/<slug>.md
/waypoints .no-surrender/specs/<slug>.md                 # graph at .no-surrender/waypoints/<slug>/
/autopilot .no-surrender/waypoints/<slug>/               # parallel build + four-block landing gate
/learn-ledger                                            # close the loop (Human Verify / MISSING candidates)
```

`/verify-diff` is optional standalone (for a branch/PR that did not come from `autopilot`). `grill-back` ends by pointing at `/flight-plan`, `flight-plan` at `/waypoints`, and `waypoints` at `/autopilot`.

## Evals

Behavioral test cases and binary LLM-as-a-Judge rubrics live under `evals/` — one file per skill plus the output style:

| File | Covers |
| --- | --- |
| `evals/grill-back.json` | Phase 0 anchoring guard, skip-when-provided, no recommendation / no yes-wording, anti-rubberstamp brake, explain-back gate |
| `evals/flight-plan.json` | Seams-before-prose with no new interview, six fixed sections with verbatim Hard Constraints at the local path, 10-second loss check + matrix coverage, missing-source honesty and tracker-only-if-asked |
| `evals/waypoints.json` | Required waypoint fields and local path, coverage table and graph report, refusal of vague ACs with verbatim HC inheritance, `Blocked by` only for real dependencies and no scope creep |
| `evals/autopilot.json` | Integration branch + parallel fresh implementers with TDD at the seam, four-block landing gate with fresh read-only evaluator and HOLD on MISSING, clean LANDED report without unrequested PR, sequential fallback when no subagents |
| `evals/verify-diff.json` | Fresh read-only reviewer + real command output evidence, four-block output with `MISSING` / assumptions / seams / `Human Verify`, skip style and no edits |
| `evals/learn-ledger.json` | Exact template + honest "None — delegation only", personal path outside the repo |
| `evals/output-style.json` | Root cause before patch, trade-off exposure, Why + Verify after edits |

The runner is a single dependency-free Node.js script — see [Scripts](#scripts).

## Scripts

Two dependency-free helpers (Node.js 18+, standard library only) live under `scripts/`.

### `scripts/run-eval.mjs`

Assembles each `evals/*.json` case with the target skill (or `output-styles/no-surrender.md`) as the system prompt, generates the assistant reply, and scores it with an LLM-as-a-Judge against the case's binary `judge_rubric`. Supports `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`.

```bash
node scripts/run-eval.mjs --dry-run                     # validate assembly, no API calls
node scripts/run-eval.mjs --skill grill-back            # run every case for one skill
node scripts/run-eval.mjs --skill autopilot --case clean-landed-report-no-unrequested-pr
ANTHROPIC_API_KEY=... node scripts/run-eval.mjs         # or OPENAI_API_KEY=...
```

Options: `--skill <name>` (eval file / skill / output-style name), `--case <id>`, `--dry-run`, `--provider anthropic|openai`, `--model <id>`, `--verbose`, `--help`. Exit code is non-zero when any case is `FAIL`/`ERROR`.

### `scripts/ledger-stats.mjs`

Summarizes the Markdown files in `$LEARN_LEDGER_DIR` (default `~/learn-ledger/`) for the last N days (default 7): total sessions, Ship count, `Learn` non-None vs `None — delegation only`, the trailing and longest consecutive `Learn: None` streak (warning check), and the most frequent `Accepted without deep review` areas.

```bash
node scripts/ledger-stats.mjs                 # last 7 days
node scripts/ledger-stats.mjs --days 30
LEARN_LEDGER_DIR=/tmp/ledger node scripts/ledger-stats.mjs --days 7
node scripts/ledger-stats.mjs --json          # machine-readable summary
```

Options: `--days N`, `--dir <path>`, `--today YYYY-MM-DD` (testing), `--json`, `--help`.

## Credits

- [Addy Osmani — Cognitive Surrender](https://addyosmani.com/blog/cognitive-surrender/) (May 2026), drawing on Steven Shaw & Gideon Nave, *Thinking - Fast, Slow, and Artificial: How AI is Reshaping Human Reasoning and the Rise of Cognitive Surrender* (Wharton School, UPenn).
- [Addy Osmani — Don't Outsource the Learning](https://addyosmani.com/blog/dont-outsource-learning/) (May 2026).
- [Matt Pocock — `grilling` / `grill-me` / `grill-with-docs` / `to-spec` / `to-tickets` / `implement-spec`](https://github.com/mattpocock/skills) for the design-tree, frontier-round structure, the facts/decisions split, the seams-before-prose principle, and the known constraints-loss hand-off (issue #341). This repo reimplements that pipeline independently; none of those skills is required.
- [Anthropic — Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) (March 2026) for the sprint contract and the generator / evaluator separation.
- [Claude Code — Best practices](https://code.claude.com/docs/en/best-practices) for the fresh read-only subagent review against the spec, `skip style`, and requiring the command + output as evidence.
