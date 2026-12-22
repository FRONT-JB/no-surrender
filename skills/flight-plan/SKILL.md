---
name: flight-plan
description: Turn an agreed grill-back session (or the current discussion) plus the repo's GLOSSARY.md and docs/adr/ into a written spec at .no-surrender/specs/<slug>.md — no issue tracker required. Proposes test seams before prose, locks Hard Constraints verbatim, and runs a 10-second loss self-check. Invoke explicitly after grill-back or any agreed design discussion ("/flight-plan", "$flight-plan").
disable-model-invocation: true
---

# Flight Plan

Turn a settled design into a **spec document** without starting the interview over and without losing what the user decided.

This is the self-contained replacement for `to-spec`. It closes the two holes that let a spec read complete while missing the user's answer:

1. **Loss on the way into prose** — ordering guarantees, negative requirements, and numeric defaults get softened into weaker sentences. `flight-plan` locks the `Hard Constraints` block from `grill-back` as a first-class section, verbatim.
2. **Re-interviewing** — the agent reopens questions the user already answered. `flight-plan` reads the settled conversation and asks the user only to confirm the **test seams** before writing.

No external tracker or skill is required: the spec goes to `.no-surrender/specs/<slug>.md` unless the user explicitly names GitHub Issues.

## Rules

- **No new interview.** Do not run `grill-back` again. Decisions already settled stay settled.
- **Facts are yours.** Read the codebase, `GLOSSARY.md`, `docs/adr/`, and existing tests yourself to find seams and conventions. Never ask the user for something the repository can tell you.
- **One confirmation only — the seams.** Before writing prose, propose the test seam(s) and wait for the user's confirmation. That is the only question this skill asks. If a real blocker stops the spec, record it under `Open Questions` on one line rather than opening a round.
- **Never invent.** If the source conversation does not state a constraint, decision, or scope boundary, do not write one. If the source is missing, say so.
- **Nothing leaves the repo unless asked.** Write the spec file only. Create a GitHub Issue only when the user explicitly asks for the issue tracker.
- **Do not write code.** Implementation happens in `waypoints` → `autopilot`.

## Inputs — look them up yourself

1. The `Hard Constraints (Non-negotiables)` block from `grill-back` Phase 3 in this conversation.
2. The agreed design conversation itself (or the user's plan document / current discussion).
3. Repo context: `GLOSSARY.md`, `docs/adr/*.md`, code and tests near the affected area.
4. Any glossary/ADR files `grill-back` already wrote in this session (they are already in the repo).

If no `Hard Constraints` block is in the conversation, derive the three categories (`Ordering`, `Negative`, `Numeric / Bounds`) only from statements the user actually made, write `None` for a category nothing was said about, and say in the report that the block came from the discussion, not a `grill-back` block.

## Step 1 — Seams before prose

Propose the test seam(s) before writing anything else. A seam is the public boundary where tests attach: an HTTP route, CLI command, UI component boundary, exported module entry, and so on.

- **Prefer the highest-level existing seam** that can observe the requirement's contract (closest to the user-facing behavior). List it first as the proposed seam.
- Add a lower-level or new seam only if no existing seam can observe the constraint, and state the cost (couples tests to internals, more setup).
- 1–3 seams at most. For each give an ID (`S-1`, ...), exact location (`path:line` or endpoint), the contract it exposes, and which requirements/constraints will be proven there.

In the same message, list every constraint that no test in this repo can observe, so the user confirms it together with the seams:

- **Operating rule** — people follow it, code does not enforce it ("do not resend after 24 hours").
- **External premise** — an outside system guarantees it ("the provider rejects a duplicate key").

Nothing else qualifies. A constraint that is slow, flaky, or awkward to test is still testable and needs a seam; one that can be checked by a command or by reading the code is not in this list either. The landing gate asks the user to accept the listed items instead of demanding a test, so a wrong entry here hides a missing test. If there are none, say so.

Present them and wait for the user to confirm or change. Then write.

## Step 2 — Write the spec (fixed sections)

Save to `.no-surrender/specs/<slug>.md` (kebab-case slug from the title; create the directory). Use exactly these sections in this order:

```markdown
# <Title>

- **Slug**: <slug>
- **Source**: grill-back session · <date> (or: discussion in this repo)
- **Repo context**: `GLOSSARY.md` term(s); `docs/adr/NNNN-...` (or `None`)

## Problem & Goal

<2–4 sentences: the problem and what done looks like.>

## Hard Constraints (verbatim)

<Copied from the grill-back block — do not paraphrase, merge, or reorder. IDs are for reference only.>

- **HC-1** · Ordering: <verbatim text>
- **HC-2** · Negative: <verbatim text>
- **HC-3** · Numeric / Bounds: <verbatim text>
- (a category with nothing settled: `- Ordering: None`)

## Test Seams

| ID | Location | Contract | Tests attach here |
| --- | --- | --- | --- |
| S-1 | `<path:line or endpoint>` | <observable contract> | <which tests/requirements> |

<Confirmed by the user. Tests attach only at these seams; no internal or bypass tests.>

## Implementation Decisions

- <decision taken from the discussion / glossary / ADR, with the reason if one was given>

## Out of Scope

- <thing the user excluded — or `None`>

## Acceptance Matrix

| ID | Requirement / Constraint | Observable outcome | Seam |
| --- | --- | --- | --- |
| HC-1 | <constraint ID and short label> | <what a test can observe> | S-1 |
| R-1 | <requirement from Problem & Goal / decisions> | <observable outcome> | S-1 |
| HC-3 | <constraint the user confirmed as not testable> | <what the user relies on instead> | Not testable: operating rule (or: external premise) |
```

Rules for the sections:

- **`Hard Constraints (verbatim)`** — the text after the category label is character-for-character the line from the source block. No softening ("gracefully", "reasonable"), no merging two items, no reordering. Keep the `Ordering` / `Negative` / `Numeric / Bounds` grouping.
- **`Test Seams`** — exactly the seams the user confirmed in Step 1; never add one quietly.
- **`Implementation Decisions`** — settled decisions only; anything the `grill-back` session left unreasoned is marked *(assumed)*.
- **`Acceptance Matrix`** — one row per `Hard Constraint` and per requirement; every row names a testable observable outcome and the seam where it will be proven. The only rows without a seam are the ones the user confirmed in Step 1 as `Not testable: operating rule` or `Not testable: external premise`; write exactly that in the `Seam` column. If any other outcome cannot be observed at a confirmed seam, go back to Step 1 rather than writing a vague row.

### Optional: GitHub Issues

Only if the user explicitly asked for GitHub Issues: create one issue with the same sections as its body (for example `gh issue create --title ... --body-file ...`) and report the URL. Never publish on your own. If the tracker tool is unavailable, save the local file and report what stopped the publish.

## Step 3 — 10-second loss check (before saving)

Before you save the file, verify these and state the result in one line in your report:

1. **Hard Constraints count** — the number of `HC-*` items equals the number in the source block; every text matches verbatim (0 dropped, 0 blurred, 0 reworded).
2. **Matrix coverage** — every `HC-*` appears in at least one `Acceptance Matrix` row.
3. **Seams** — only confirmed seams appear, each seam is used by at least one matrix row, and every `Not testable` row was confirmed by the user in Step 1.
4. **No invention** — every decision, scope exclusion, and requirement traces to the conversation, glossary, or ADR.

If any check fails, fix the spec before saving. If the source block or conversation is not in this session, state that and check the spec against its own text instead — never guess what was agreed.

## Output

After saving, print only:

```text
## flight-plan · <slug>

Saved: `.no-surrender/specs/<slug>.md`
Hard Constraints: N locked verbatim (Ordering x, Negative y, Numeric/Bounds z)
Seams: S-1 `<location>` (; S-2 ...)
Acceptance Matrix: M rows (Not testable, confirmed by you: HC-n, ... or None)
Loss check: 0 missing / 0 blurred / 0 invented
Next: `/waypoints .no-surrender/specs/<slug>.md` (Codex: `$waypoints ...`)
```

The spec is the deliverable; do not summarize its prose back to the user.
