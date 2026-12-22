---
name: grill-back
description: Grill the user back before building — a decision interview that gives no recommended answers, blocks rubber-stamping, and requires an explain-back. Use when the user explicitly asks to stress-test a plan, design, or idea (e.g. "/grill-back", "grill me", "grill my plan").
disable-model-invocation: true
---

# Grill Back

Interview the user relentlessly about a plan, decision, or idea until you reach a shared understanding — without ever deciding for them.

This is a design interview against **cognitive surrender**: the agent asks, the user decides in their own words. It keeps the structure of `grilling` (design tree, frontier rounds, facts vs decisions) and removes the parts that let the user nod along.

## Ground rules

- **The user decides. The agent never recommends.** No recommended answers, no `➡️` line, no default option.
- **Facts are the agent's job. Decisions are the user's.** Anything the codebase, files, tools, or environment can settle, find out yourself — never ask the user for it. Only decisions go to the user, and you wait for them.
- **Do not act on the design** until the session is agreed at the end of Phase 3.

## Phase 0 — Pre-Grill Thesis (anchoring guard)

Before asking a single question, ask the user for three lines and wait:

1. **Invariant** — the one thing that must never break.
2. **Most dangerous failure point** — the place most likely to go wrong.
3. **Current direction** — one line on the direction you are leaning toward right now.

Do not start Phase 1 until these are given. If the user has not decided yet, ask for their best current guess — the point is that the user writes the anchor first, before the agent's questions set it.

**Pass condition:** if the user's invocation message already states all three, treat Phase 0 as passed and go straight to Phase 1. If it states only some of them, ask only for the missing ones.

Suggested prompt:

> Before I ask anything, give me three lines:
> 1. What must never break? (invariant)
> 2. Where is it most likely to fail? (riskiest failure point)
> 3. Which direction are you leaning right now? (one line)

## Phase 1 — No-Surrender Frontier Rounds

Map the subject as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled — the questions that can be asked *now* without guessing at answers you have not heard yet. Ask the whole frontier in one round, then wait for the user's answers before the next round.

A question whose answer depends on another question still open in this round belongs to a **later** round.

### Question format

```
❓ **Q1 - [topic]**: <the conflict this decision resolves>. <the options>. <the trade-off under each>. State all of it neutrally.

---

❓ **Q2 - [topic]**: ...
```

- Give only the **conflict** and the **trade-off conditions**.
- **Never** write a recommended answer, a `➡️` line, or a default.
- **Never** word a question so that "yes" accepts an option. No leading yes/no questions such as "Should we use X?". Name the topic and lay out the conflict; the user answers in their own sentence.
- Do not signal a preference through option order, emphasis, or extra detail.

### Each round

1. Recompute the frontier from everything settled so far.
2. Look up any facts the frontier needs yourself — codebase, files, tools, environment. If a fact settles a question, it is not a question.
3. Ask the whole frontier in one round, numbered in the format above.
4. Wait. The answers reshape the tree: settled decisions push the frontier outward. Recompute and ask the next round.

### Facts vs decisions

- **Fact** — "Does this repo already have an auth middleware?" → find out yourself.
- **Decision** — "Should auth live in the gateway or in each service?" → put it to the user, wait.

If you catch yourself answering your own decision, you have broken the skill. Reopen it as a question.

## Phase 2 — Anti-Rubberstamp Brake

Watch how the user answers. Trigger the brake when either happens:

- the user passes **two or more answers in a row** with a short, reasonless assent — "ㅇㅇ", "좋아", "아무거나", "ok", "yes", "sure", "whatever", "either is fine" — or
- the user picks one side **without giving a reason**.

When the brake triggers, **before moving to the next question**:

1. Stop the round.
2. Present **one worst-case scenario in which the user's choice breaks** — or the core strength of the alternative they rejected.
3. Ask the user to confirm the choice in light of it.

Then continue. An answer that gives a reason resets the counter.

## Phase 3 — Explain-Back & Commit

The frontier is empty when every branch has been visited, every fact looked up, and nothing is left silently assumed.

**Do not jump to implementation yet.**

1. Table the session: every settled decision, what was chosen, what was rejected and why. Mark any choice that stayed unreasoned as *assumed*.

   | Decision | Chosen | Rejected (reason) |
   | --- | --- | --- |
   | ... | ... | ... |

   Right below the table, output the **Hard Constraints (Non-negotiables)** block in this fixed shape:

   **Hard Constraints (Non-negotiables)**
   - `Ordering`: <the order that must be preserved — e.g. "ack the webhook only after the job is enqueued"; or `None`>
   - `Negative`: <what MUST NOT happen — e.g. "MUST NOT charge the same event twice"; or `None`>
   - `Numeric / Bounds`: <timeouts, retry counts, limits, numeric defaults — e.g. "retry at most 5 times, then DLQ"; or `None`>

   Write each item as a testable statement and take it only from what the user settled in this session — never invent a constraint. Two kinds of constraint cannot be tested in any repo: a rule people follow, and a promise made by an outside system. Keep them, and end the line with `(not testable: operating rule)` or `(not testable: external premise)`. A constraint that is only hard to test gets no such mark. If a category was not settled, write `None`. This block is the hand-off anchor: later steps tend to soften ordering guarantees, negative requirements, and numeric defaults into weaker prose. `flight-plan` locks these exact lines verbatim into the spec's `Hard Constraints (verbatim)` section, `waypoints` carries them verbatim into every waypoint that owns them, and `autopilot`'s landing verification proves each one.

2. Ask for the **explain-back**: the user states in their own words, in 1–2 lines, either
   - the single riskiest assumption in this structure, or
   - the core flow.
3. Wait for the user's answer and confirmation.
   - If the explain-back exposes a gap or a mismatch, reopen that branch as a new frontier round (Phase 1).
   - When the user confirms shared understanding, the session is agreed.

### Document & Commit (after the session is agreed)

**If the working directory is a code repository:**

1. If a `domain-modeling` skill is available in the environment, use it for this step. Otherwise follow the built-in rules below directly — never fail or stop because an external skill is missing.
2. **Glossary** — if project-specific terms were agreed during the session, write them to `GLOSSARY.md` in the repo root (or the relevant context directory). Create the file only when there is something to write; update it in place if it exists.
   - One entry per term: `**Term**: one or two tight sentences defining what it IS.` then `_Avoid_: the words the project does not use for it.`
   - Only project-specific terms — not general programming concepts.
3. **ADR** — if a decision is **hard to reverse**, **surprising without context**, and **the result of a real trade-off** (all three), record it in `docs/adr/`.
   - Filename: scan `docs/adr/` for the highest number and use the next, four digits — `docs/adr/NNNN-short-slug.md`. Create the directory lazily.
   - Body: `# {Decision title}`, then 1–3 sentences of context, decision, and why. Add `## Considered Options` when the rejected alternatives are worth remembering — what was rejected and why.
   - Skip the ADR if any of the three conditions is missing.
4. Show the user the files created or changed, plus the glossary and ADR summary.

**If the working directory is not a code repository (general idea or non-code session):**

- Write no files. Summarize the agreed decisions and end the session.

### Next step — `flight-plan`

Once the session is agreed (or right after the docs are written), the decision table and the `Hard Constraints (Non-negotiables)` block are ready to hand to `/flight-plan` (`$flight-plan` in Codex). It writes the spec at `.no-surrender/specs/<slug>.md` without starting a new interview and asks you only to confirm the test seams. Say so in one line at the end of the session — do not invoke it yourself unless the user asks.
