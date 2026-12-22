---
name: waypoints
description: Break a flight-plan spec at .no-surrender/specs/<slug>.md into a dependency-ordered task graph of verifiable waypoints (tickets) saved at .no-surrender/waypoints/<spec-slug>/WP-01-<slug>.md — or GitHub Issues if asked. Every waypoint carries Blocked by, Target Seam, Inherited Hard Constraints verbatim, and Testable Acceptance Criteria, followed by a Hard Constraint coverage report. Invoke explicitly after flight-plan ("/waypoints", "$waypoints").
disable-model-invocation: true
---

# Waypoints

Turn a `flight-plan` spec into a **dependency graph of small, verifiable waypoints** (tickets), each carrying the part of the spec it is responsible for — so the independent ones can run in parallel and every constraint survives into the implementation.

This is the self-contained replacement for `to-tickets`. What is different:

- Every waypoint names a **`Target Seam`** from the spec — tests attach there and nowhere else.
- Every waypoint copies its **`Inherited Hard Constraints`** verbatim from the spec (never paraphrased), so the constraint sits inside the ticket being implemented, not in a document the implementer may never re-read.
- **`Blocked by`** edges make the task graph explicit, so the ready frontier (waypoints with no open blocker) can run in parallel.
- A **coverage check** right after decomposition proves that every spec Hard Constraint, seam, and Acceptance Matrix row lands in at least one waypoint.

## Rules

- **No new interview, no redesign.** If the spec is ambiguous, list it on one line in the report; do not invent.
- **Nothing added.** Scope comes from the spec only — no new feature, module, default, or refactor.
- **Verbatim constraints.** `Inherited Hard Constraints` text is copied character-for-character from the spec's `Hard Constraints (verbatim)` block. Keep the `HC-*` IDs.
- **Testable only.** An acceptance criterion with vague words ("gracefully", "reasonable", "robustly") is a defect; write the exact condition, number, or observable. The one exception is a matrix row the spec marks `Not testable`: copy the mark as the criterion (`**(HC-6)** Not testable: operating rule — no test; the user accepts it at landing`). Never add the mark yourself.
- **Local by default.** Files go to `.no-surrender/waypoints/<spec-slug>/`. Create GitHub Issues only when the user explicitly asks for the tracker.

## Inputs — look them up yourself

1. The spec: `.no-surrender/specs/<slug>.md` (or the path the user gave).
2. `<spec-slug>` = the spec filename without `.md`.
3. Check the repo for the files and tests at each `Test Seam` so `Target Seam` locations are real.

## Decomposition

Split the spec so each waypoint is the **smallest slice that can be proven at its Target Seam**:

- Order by dependency (schema/data → core behavior → edge constraints → integration), but split whatever is independent.
- Prefer vertical slices (a testable path through the seam) over horizontal layers (all models, then all handlers).
- One waypoint is one fresh implementer's job (roughly one sitting) and owns at least one `Testable Acceptance Criterion`.
- `Blocked by` records a real dependency only: it consumes output, schema, state, or a seam another waypoint creates. No edges between truly independent waypoints — that is what lets `autopilot` run them in parallel.

### File per waypoint

`.no-surrender/waypoints/<spec-slug>/WP-NN-<slug>.md` (2-digit zero-padded, in dependency order):

```markdown
# WP-01 — <Title>

- **Spec**: `.no-surrender/specs/<spec-slug>.md`
- **Blocked by**: None  (or: WP-01, WP-03)
- **Target Seam**: S-1 — `<location>`

## Inherited Hard Constraints

<Verbatim lines from the spec block — do not paraphrase. `None` if this waypoint owns none.>

- **HC-1** · Ordering: <verbatim text>

## Scope

- <1–3 bullets: what this waypoint changes — inside the spec only.>

## Testable Acceptance Criteria

1. **(HC-1)** <observable, testable statement with the exact number/condition/error — written so a test at the Target Seam fails first and then passes>
2. <...>
```

## Coverage check (after writing every file)

Run these four checks and report them:

1. **Hard Constraints coverage** — every `HC-*` in the spec appears in the `Inherited Hard Constraints` of at least one waypoint, verbatim. A constraint with no waypoint is `MISSING` — fix the waypoint set before finishing. If it cannot be mapped without inventing scope, stop and report it as `MISSING` with the reason.
2. **Seam coverage** — every seam from the spec's `Test Seams` is the `Target Seam` of at least one waypoint, and no waypoint names an unconfirmed seam.
3. **Matrix coverage** — every `Acceptance Matrix` row (`HC-*` or `R-*`) is covered by at least one waypoint's acceptance criteria.
4. **Graph validity** — every `Blocked by` references an existing WP ID, there are no cycles, and at least one root has `Blocked by: None`.

## Optional: GitHub Issues

Only when the user explicitly asks: create one issue per waypoint (title `WP-NN — <Title>`, body = the waypoint file), record blockers in the issue body or native links when the CLI supports them, and report the issue numbers with the same coverage table. Never publish on your own.

## Output

```text
## waypoints · <spec-slug>

Written: N waypoints in `.no-surrender/waypoints/<spec-slug>/`
- WP-01-<slug>.md — <title> — Blocked by: None — Seam S-1
- WP-02-<slug>.md — <title> — Blocked by: WP-01 — Seam S-1
Graph: WP-01 → WP-02 → WP-04; WP-01 → WP-03 → WP-04

Coverage: K/K Hard Constraints mapped, S/S seams used, M/M matrix rows covered
Not testable per spec: HC-n, ... (or None)

| Hard Constraint | Waypoints |
| --- | --- |
| HC-1 · Ordering | WP-01 |
| HC-2 · Negative | WP-03 |
```

If anything is `MISSING`, add a short `HOLD` list under the table (constraint verbatim · state · why) and stop there — do not hand off to `autopilot` until it is fixed. Otherwise end with:

```text
Next: `/autopilot .no-surrender/waypoints/<spec-slug>/` (Codex: `$autopilot ...`)
```
