---
name: spec-guard
description: Pre-implementation loss check — compares the agreed Hard Constraints and test seams against the spec and tickets produced by /to-spec and /to-tickets, reports only dropped, blurred, or invented scope, and prints "PASS — ready for /implement-spec" in one line when nothing is lost. Invoke explicitly after /to-spec and /to-tickets, before /implement-spec ("/spec-guard", "$spec-guard").
disable-model-invocation: true
---

# Spec Guard

A one-minute gate between the spec documents and implementation. It checks for **loss only** — it never starts an interview, never redesigns, never comments on style.

Why this gate exists: later steps soften precise answers — ordering guarantees, negative requirements, and numeric defaults — into weaker prose, so the spec and tickets can read complete while missing what the user actually decided. That failure is tracked upstream as [mattpocock/skills#341](https://github.com/mattpocock/skills/issues/341) and called out in the `grill-with-docs` docs ("re-read the spec against your own answers rather than assuming it captured them"). Anthropic's harness design closes the same gap with a **sprint contract**: agree on what "done" looks like, in verifiable terms, before any code is written. `spec-guard` is the smallest version of that contract check.

## When to run

- Right after `/to-spec` and `/to-tickets` (or any spec + ticket generation), before `/implement-spec`.
- Not during the interview (that is `grill-back`), not after implementation (that is `verify-diff`).
- Speed rule: read the acceptance criteria, the `Hard Constraints`, and the seams — not every line of prose. This gate must not become a bottleneck.

## Inputs — look them up yourself

Facts are yours to find; never ask the user for them.

1. The spec (from `/to-spec`).
2. The ticket(s) (from `/to-tickets`).
3. The source of truth to compare against, in this order of preference:
   - the **`Hard Constraints (Non-negotiables)`** block from `grill-back` Phase 3, if it is in the conversation;
   - otherwise the interview conversation itself, or the user's plan document / original request.
4. The **test seams** agreed in the spec — the public boundaries where tests will attach.

## What to check (loss only)

Run these three checks and nothing else:

1. **Constraint survival** — every `Ordering`, `Negative`, and `Numeric / Bounds` item appears in a ticket's acceptance criteria as a testable statement.
   - `MISSING` — the constraint is in no acceptance criterion.
   - `BLURRED` — it appears, but softened beyond testability (e.g. "retry at most 5 times, then DLQ" → "handle failures gracefully"; "MUST NOT charge twice" → "be careful about duplicates"; "timeout 5s" → "use a reasonable timeout").
2. **Seam survival** — the test seam(s) agreed in the spec are present in the tickets: each ticket names the seam its tests attach to, and no ticket directs the implementer to test internals or to bypass the seam. A seam the spec never agreed to is a finding too.
3. **Scope creep** — anything in the spec or tickets that was not in the source conversation or plan: a new feature, module, default, or refactor nobody asked for. As `to-spec` puts it, if the spec states something the user never said, that is a defect.

## Rules

- **No new interview.** Do not ask design questions. If something is genuinely ambiguous, list it as one line under the table — do not open a round.
- **No style comments.** Wording, formatting, naming, and phrasing preferences are out of scope.
- **Do not fix the documents.** Report only. The user decides whether to go back to `/to-spec` / `/to-tickets`.
- **Do not soften your own report.** Quote the constraint verbatim and cite the ticket acceptance criterion.
- If the source conversation is not available (new session), say so and check against the spec's own `Hard Constraints` / `Out of Scope` sections instead — never guess what was agreed.

## Output

### Clean

One line, nothing else:

```
PASS — ready for /implement-spec
```

### Findings

A short table, then stop:

```markdown
## spec-guard · HOLD

| Check | Constraint (verbatim) | State | Where / Evidence |
| --- | --- | --- | --- |
| Negative | "MUST NOT charge the card twice for one event" | MISSING | no ticket acceptance criterion mentions it |
| Numeric | "retry ≤ 5, then DLQ" | BLURRED | T-2 AC3: "retry failures gracefully" |
| Seam | tests attach at `POST /webhooks/billing` | MISSING | T-3 says to test the internal queue handler |
| Scope | — | ADDED | T-4 adds an admin retry UI never discussed |

→ Fix the spec/tickets and run `/spec-guard` again before `/implement-spec`.
```

`Check` is one of `Ordering` / `Negative` / `Numeric` / `Seam` / `Scope`. Keep it to the table and the closing line — do not start implementing.
