---
name: autopilot
description: Run a waypoints task graph end to end — create an integration branch, dispatch ready-frontier waypoints to fresh parallel implementation subagents (TDD first at each Target Seam, worktree isolation where supported), merge them, then run the verify-diff four-block landing verification with a fresh read-only evaluator subagent. Reports LANDED or HOLD with evidence. Invoke explicitly after waypoints ("/autopilot", "$autopilot").
disable-model-invocation: true
---

# Autopilot

Fly a `waypoints` graph from the first ready waypoint to a verified landing, without a human round-trip between waypoints.

This is the self-contained replacement for `implement-spec`. Two principles carry it:

- **Generator / evaluator separation.** Fresh implementation subagents write the code; a separate, fresh, read-only evaluator that wrote none of it runs the `verify-diff` four-block landing verification at the end. An agent grading its own work skews positive, and green unit tests miss gaps in the real path and at boundaries.
- **Parallel where independent, serialized by edges.** Waypoints with no open `Blocked by` run concurrently (each in its own worktree/branch where the environment supports it); dependents wait until their blockers are merged.

State: integration branch `autopilot/<spec-slug>`, one branch per waypoint, never touching the base branch until the user decides.

## Rules

- **Never commit to the base branch.** Work only on the integration branch and the per-waypoint branches that merge into it.
- **Fresh context per waypoint.** Each implementer did not see the others' work and receives only the spec, its own waypoint, and the repo. Never reuse one implementer's context for a second waypoint.
- **No self-grading.** Landing verification comes from a fresh read-only evaluator that wrote none of the code. If the environment has no subagent facility, do the pass read-only in the main session and state that it was not independent; if the main session also wrote code, say so.
- **TDD at the seam.** Tests attach only at the waypoint's `Target Seam`, and are written red before the code that makes them green.
- **Do not add.** Implement only `Scope` and `Testable Acceptance Criteria`, keep every `Inherited Hard Constraint` verbatim, and add no default, fallback, module, or refactor the spec did not ask for.
- **Evidence over summary.** A landing row is `OK` only from a real `test file:line` plus actual run output — never from an implementer's sentence.
- **No unrequested publishing.** Do not open a PR, merge to the base branch, or publish anything unless the user asked.

## Phase 0 — Preflight

1. Locate the waypoint directory `.no-surrender/waypoints/<spec-slug>/` (or the path the user gave) and the spec `.no-surrender/specs/<spec-slug>.md`. If none is given and exactly one waypoint directory exists, use it; otherwise ask which one.
2. Read every waypoint and validate: required fields present (`Blocked by`, `Target Seam`, `Inherited Hard Constraints`, `Testable Acceptance Criteria`), graph acyclic, every blocker references an existing WP, and every spec `Hard Constraints` item is inherited somewhere. If the graph is invalid, stop and report — do not start.
3. Record `git rev-parse HEAD` as `<base>`, then sort every path in `git status --porcelain --untracked-files=all`. The earlier steps save their files without committing them, so uncommitted plan files are expected:
   - **Plan files** — the spec, this waypoint directory, and the `GLOSSARY.md` / `docs/adr/` files named in the spec's `Repo context`. Carry them into step 4.
   - **Other files under `.no-surrender/`** — plans for other specs. Leave them uncommitted.
   - **Anything else** — the user's own work. Stop and list the paths; do not commit, stash, or discard them.
4. Create the integration branch: `git switch -c autopilot/<spec-slug> <base>`. Commit the uncommitted plan files there, before any worktree exists, because a new worktree contains only committed files. Stage them by explicit path, never `git add -A`: `git add -- <plan files>`, then `git commit -m "docs: add <spec-slug> plan"`. Skip the commit if they are already committed.
   - If `git check-ignore` matches the plan files, the user keeps them out of git. Do not force-add them; copy the spec and the waypoint file to the same paths in each worktree.
5. Note the repo's test command (or the one named in the spec/waypoints).

## Phase 1 — Build the ready frontier

Loop until every waypoint is merged:

1. **Frontier** = waypoints whose `Blocked by` are all `MERGED`.
2. **Dispatch the whole frontier at once.**
   - Where the environment supports subagents and worktrees (Claude Code subagents/worktree isolation, Codex subagents, or plain `git worktree add` plus a fresh agent session), give each ready WP its own branch `autopilot/<spec-slug>--WP-NN-<slug>` (`--`, not `/`: git cannot create a branch nested under the existing `autopilot/<spec-slug>`) and worktree from the current integration branch, and run them concurrently.
   - Where it supports subagents but not worktrees, run ready WPs concurrently only if their scopes do not touch the same files; otherwise run them one at a time.
   - Where it has no subagent facility, run the frontier sequentially, each in a fresh session/context, and say so in the final report.
3. **Implementer brief** (fresh — hand it only this):

```text
You implement one waypoint on branch <branch>. Work only in this worktree.
Read the spec `<spec path>` and your waypoint `<waypoint path>`.

- Write the failing test(s) first, attached only at the Target Seam named in the waypoint.
- Implement the smallest change that makes them pass and keeps every Inherited Hard Constraint exactly as written.
- Do only what Scope and Testable Acceptance Criteria say. No extra defaults, fallbacks, modules, or refactors.
- Do not edit files outside this waypoint's Scope.
- Run the test command; return: changed files, the exact test command, and its key output lines (pass/fail counts, exit code).
- Do not comment on style. Do not merge, push, or reset branches.
```

4. **Merge each finished waypoint** into the integration branch (`--no-ff` is fine), then rerun its seam tests on the merged result.
   - On conflict or red tests: send the failing output back to that waypoint's implementer, at most 2 attempts (same WP, fresh brief). If it is still red, stop the loop and report `HOLD — WP-NN` with the evidence. Do not proceed to landing.
   - Mark the WP `MERGED` only after its tests pass on the merged integration branch.
5. Recompute the frontier and continue. Launch independent ready WPs concurrently rather than one by one; never launch a dependent before its blocker is `MERGED`.

## Phase 2 — Landing verification (the `verify-diff` four-block gate)

Runs only after every waypoint is `MERGED`. This is the same contract as the `verify-diff` skill (this section is the standalone copy).

1. **Fix the target and gather real evidence** on the integration branch:
   - diff range `<base>...HEAD` and `git log <base>..HEAD --oneline`;
   - run the full test command; record the exact command and key output lines (pass/fail counts, failing test names, exit code). Never accept "all tests pass" as a sentence.
2. **Spawn a fresh read-only evaluator** that did not write any of the code:
   - Claude Code: a subagent limited to `Read, Grep, Glob`; Codex: a new read-only subagent.
   - Hand it only the diff range, the spec, the waypoints, and the raw test output — not the implementers' summaries. If Phase 0 made a plan commit, name it: it holds reference documents, not implementation.
   - No subagent facility: do the pass read-only in the main session and state that it was not independent; if the main session also wrote code, say so.
   - Brief:

```text
You did not write this code. Read diff <base>...HEAD, the spec, the waypoints, and the test files.
Map every Hard Constraint (first) and every other requirement to the test that proves it (file:line) and the raw run output.
- No test, mock-only coverage, or prose-only claim → MISSING. Manual command proof is allowed → mark MANUAL.
- Row the spec's Acceptance Matrix marks "Not testable" → NEEDS ACCEPTANCE, with what the user relies on. Only the spec can grant this: a row without the mark stays MISSING, however hard it is to test.
- Flag defaults, fallbacks, bypasses, or modules the spec did not ask for (Unrequested Assumptions).
- Flag deviation from the agreed seams or module/state ownership changes (Seam & Boundary Check).
- Pick 1–2 file:line Human Verify targets — the riskiest assumption or the thinnest evidence.
- Skip style, naming, formatting, refactors. Do not edit files.
Use only these states: OK, MISSING, MANUAL, NEEDS ACCEPTANCE.
Return exactly the four blocks: 1. Spec ↔ Evidence, 2. Unrequested Assumptions, 3. Seam & Boundary Check, 4. Human Verify (1–2 targets).
```

3. **Fixed four-block output** from the evaluator (identical to `verify-diff`):

| Block | Content |
| --- | --- |
| **1. Spec ↔ Evidence** | Every `Hard Constraint` first, then every other requirement → `test file:line` + run result. `OK` only with a real test/command; mock-only or prose-only → `MISSING`; manual proof → `MANUAL`; marked `Not testable` in the spec → `NEEDS ACCEPTANCE`. |
| **2. Unrequested Assumptions** | Defaults, fallbacks, bypasses, or modules the spec never asked for (`None` if clean). |
| **3. Seam & Boundary Check** | Deviation from confirmed seams or ownership outside the spec (`None` if clean). |
| **4. Human Verify (1–2 targets)** | 1–2 `file:line` spots to check by eye; these and every `MISSING` or `NEEDS ACCEPTANCE` row are candidates for `Accepted without deep review` in `learn-ledger`. |

`Skip style` throughout: no style findings, and the evaluator edits nothing.

## Phase 3 — Gate and report

- **Any `MISSING` row or critical spec violation → `HOLD`.** Report the four blocks, name the responsible waypoint(s), leave the integration branch intact (do not merge to base), and state exactly what must change. Never soften a `MISSING` into a note, and never turn it into `NEEDS ACCEPTANCE` because a test is hard to write. If a `MISSING` row turns out to be an operating rule or external premise that the spec did not mark, the fix is for the user to confirm the mark in the spec; do not add it yourself.
- **No `MISSING` row and no critical violation → `LANDED`** (on the integration branch). `NEEDS ACCEPTANCE` rows do not block landing, because no code change can clear them. List each one under `Needs your acceptance` with what breaks if it is false; the user accepts them by deciding to merge.
- **Only if the user asked to open a PR**: push the integration branch, open it (`gh pr create ...`), and report the URL and state. Otherwise report the branch only — never push or open a PR unasked.

Final report shape:

```text
## autopilot · <spec-slug> · LANDED | HOLD

Integration branch: `autopilot/<spec-slug>` from `<base>` — commits A..B
Plan files: committed on the integration branch in `<commit>` | already committed | git-ignored, copied to each worktree
Waypoints: N/N merged — WP-01, WP-02, ... (parallel batches: [WP-01, WP-02], [WP-03])
  WP-01 — `<test command>` → X passed, 0 failed, exit 0

Test evidence: `<command>` → <pass/fail counts, key lines, exit code>

<four-block landing verification, verbatim>

Needs your acceptance: <HC-n — what you rely on — what breaks if it is false> (or None)

Next: `/learn-ledger` — Human Verify targets and MISSING / NEEDS ACCEPTANCE rows above are Accepted-without-deep-review candidates; the merge decision is the user's.
```
