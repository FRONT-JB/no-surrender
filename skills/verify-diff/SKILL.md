---
name: verify-diff
description: Post-implementation evidence gate — a fresh read-only subagent that did not write the code compares the integrated diff, the test files, and the spec, mapping every Hard Constraint and requirement to a test file:line plus real run output. Skips style and general code review. This is the same four-block landing verification that /autopilot runs at the end of its run; invoke /verify-diff standalone right before merging an integration branch or PR ("/verify-diff", "$verify-diff").
disable-model-invocation: true
---

# Verify Diff

The gate after `autopilot`'s build loop — `autopilot` runs this exact four-block verification as its Phase 2 landing step — or standalone right before merging an integration branch or PR. It answers one question: **is there evidence that every constraint the user decided actually holds in the diff?**

It does not write code, does not repeat the general code review, and does not comment on style. `autopilot` and `verify-diff` share this contract: when `autopilot` runs it, the same Step 1–3 rules and four-block format apply unchanged.

Why this shape:

- Claude Code's official best practices: get the review from **someone who didn't write the code** — a fresh subagent limited to read-only tools (`Read, Grep, Glob`) told to review the diff against the spec, check that every requirement is implemented and the listed edge cases have tests, report only gaps that affect correctness, and **skip style**. And: ask for evidence — **the command that was run and its output** — because "all tests pass" on its own tells you very little.
- Anthropic's harness design (`Harness design for long-running apps`): separate the **generator** (the agent doing the work) from the **evaluator** (the agent judging it). An agent grading its own work reliably skews positive, and passing unit tests miss gaps in the real path and at boundaries.
- Implementation (autopilot's build loop and any implementer) already reports passing tests. Repeating a general code review is pure noise; this skill fills only the evidence holes it leaves.

## Step 1 — Fix the verification target and gather real evidence

1. Identify the integration branch or PR and its diff range. Default: `<base>...HEAD` (e.g. `git diff main...HEAD`, `git log main..HEAD`), plus uncommitted changes if any.
2. Read the reference documents: the spec (`.no-surrender/specs/<slug>.md`), the waypoints (`.no-surrender/waypoints/<slug>/`) or tickets, and the `Hard Constraints (Non-negotiables)` block if it is in the conversation.
3. Collect the **real test evidence**:
   - run the test command(s) for the changed area (or the repo's standard check command from the spec/tickets);
   - record the **exact command** and the **key output lines** — pass/fail counts, failing test names, exit code;
   - if the tests were just run in this session, take that command and its verbatim output. Never carry over only a summary sentence like "all tests pass".

## Step 2 — A fresh read-only reviewer

Spawn a **fresh subagent that has not seen the implementation**:

- **Claude Code** — a subagent restricted to read tools (`Read`, `Grep`, `Glob`), or the built-in read-only review agent. Hand it the diff range, the spec/tickets, and the raw test output.
- **OpenAI Codex** — a new, read-only subagent with the same brief.
- If the environment has no subagent facility, do the same pass yourself in a read-only mindset and state in the output that the check was not an independent reviewer.

Reviewer brief:

```
You did not write this code. Read the diff <base>...HEAD, the spec and waypoints/tickets you were given, and the test files.
Map every requirement and Hard Constraint to the test that proves it (file:line) and the run output given to you.
- A requirement with no test, or whose test only asserts on a mock instead of the real path, is MISSING.
- A row the spec's Acceptance Matrix marks "Not testable" is NEEDS ACCEPTANCE, with what the user relies on. Only the spec can grant this: a row without the mark stays MISSING, however hard it is to test.
- Flag any default, fallback, or module the spec did not ask for (Unrequested Assumptions).
- Use only these states: OK, MISSING, MANUAL, NEEDS ACCEPTANCE.
- Flag any deviation from the agreed test seams, or any change in module/state ownership outside the spec.
- Skip style, naming, formatting, and refactor suggestions. Do not edit files.
Return the four blocks below, nothing else.
```

The reviewer is read-only: it reads, searches, and reasons. Test runs belong to the main session (Step 1), and their raw output is handed to the reviewer. When `autopilot` invokes this step it uses the same brief and the same four blocks below — do not fork the format.

## Step 3 — Fixed four-block output

```markdown
## verify-diff · <branch or PR> · <base>...HEAD

Test evidence: `<command>` → <pass/fail counts, key lines, exit code>

### 1. Spec ↔ Evidence
| Hard Constraint / Requirement | Test file:line | Run result | State |
| --- | --- | --- | --- |
| Ordering: webhook ack only after enqueue | `tests/webhook.test.ts:42` | PASS | OK |
| Negative: MUST NOT charge twice | — | — | MISSING |
| Negative: no manual resend after 24h | — | — | NEEDS ACCEPTANCE (operating rule) |

### 2. Unrequested Assumptions
- `src/retry.ts:18` — default timeout 3s with no basis in the spec (or `None`)

### 3. Seam & Boundary Check
- `src/queue.ts:5` — tests attach to the internal handler instead of the agreed `POST /webhooks/billing` seam (or `None`)

### 4. Human Verify (1–2 targets)
- `src/retry.ts:60-84` — backoff boundary; check the off-by-one between attempts 4 and 5
> These targets and every MISSING or NEEDS ACCEPTANCE row are candidates for `Accepted without deep review` in `learn-ledger`.
```

Field rules:

- **State**: `OK` only when a real test or command output proves the constraint. No test, mock-only coverage, or a requirement only described in prose → `MISSING` (add the reason in parentheses). Manual command evidence (e.g. a `curl` run) is allowed — record the command and mark it `MANUAL`. `NEEDS ACCEPTANCE` only when the spec's `Acceptance Matrix` marks the row `Not testable: operating rule` or `Not testable: external premise`; it asks the user to accept what no test can prove and does not block a merge by itself. Without that mark in the spec the row stays `MISSING`; if it looks like an operating rule or external premise, say so and let the user decide whether to mark the spec.
- **Spec ↔ Evidence** lists every item in `Hard Constraints` first, then every other requirement in the spec/tickets.
- **Unrequested Assumptions** is where the implementer quietly decided for the user — a default value, a fallback, a bypass, an extra module. Write `None` when there is none.
- **Seam & Boundary Check** compares against the seams the spec agreed and the spec's module/state ownership. Write `None` when clean.
- **Human Verify** is 1–2 places, never a reading list. Pick the riskiest assumption or the thinnest evidence.

## Rules

- **Skip style.** Formatting, naming, phrasing, and general refactoring are not findings here.
- **Report, do not fix.** Do not edit code and do not reopen the design. The user decides whether to merge, send back, or accept.
- **No evidence, no OK.** Never mark a row `OK` from the implementer's summary or from reading the code alone.
- When everything is clean, the four blocks still print — `None` in blocks 2–3 and one or two targets in block 4.
