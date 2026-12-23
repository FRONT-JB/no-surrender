---
name: autopilot
description: Implement eligible waypoints on an integration branch. Verify the final target with a fresh reviewer. Repair deviations and report LANDED or HOLD. Invoke explicitly with /autopilot or $autopilot.
disable-model-invocation: true
---

# Autopilot

Run the approved graph without asking between routine tasks. Preserve the base branch and unrelated changes.
Do not push, open PRs or merge into base without an explicit request for that action.
Use English for internal briefs. Report to the user in their language with the fixed English labels below.

## Phase 0 — Preflight and resume

1. Resolve `.no-surrender/waypoints/<spec-slug>/` and its approved spec. If multiple targets fit, ask which one.
   Reject interview notes and unapproved drafts. Compare the actual files with the approved version.
2. Validate Scope, Blocked by, Preconditions, Target Seam, Inherited Hard Constraints, Acceptance Criteria and Verification.
   Require unique IDs, existing blockers, a root, no cycles, verbatim HC coverage and complete matrix coverage.
   Map each row to its approved seam or exact confirmed exception. Read older matrix Seam cells as Verification.
   If the graph is invalid, stop before edits. Keep unresolved prerequisites blocked.
3. Identify focused commands and the full required command. Check project gates and test discovery.
4. For a new run, record `git rev-parse HEAD` as `<base>`. Inspect every staged, unstaged and untracked path with
   `git status --porcelain --untracked-files=all`. Identify this spec, its WPs and only its named, verified glossary or ADR edits.
   Leave other verified plans under `.no-surrender/` untouched. For unrelated or mixed changes, name the paths and stop
   before branching. Never stash, reset, discard or force-add them.
   Create the integration branch with `git switch -c autopilot/<spec-slug> <base>`.
   Before creating any worktree, commit only changed, non-ignored plan files there. List exact paths in both commands:
   `git add -- <paths>` then `git commit --only -m "docs: add <spec-slug> plan" -- <paths>`. Skip if already committed.
   Identify these commits as reference documents in the review. If plans are ignored, pass only the spec and assigned WP
   as read-only input. If paths are needed, copy them to the same ignored paths without overwriting existing work.
   When other plans remain, run integration checks from a clean worktree at the verified tip. Preserve the original index.
5. If the branch exists, do not recreate it. Match the previous report, original base, branch, spec and WP history.
   Match the reported SHA to the current checkout. Inspect staged, unstaged and untracked changes.
   If dirty, identify the owner of each edit. Preserve unrelated work in place.
   Integrate only verified task commits. Resume verification in a clean worktree at the verified integration tip.
   Verify that each WP commit contains its assigned work and is reachable from integration.
   Recheck completed seam tests. A branch point alone never proves MERGED.
   For a failed integration, state whether evidence is missing or code is defective.
   Require a new corrective commit for a remaining defect.
   Preserve pending commits and running work. Resume the failed step. If provenance is unclear, report HOLD.

## Phase 1 — Build and integrate

Select only unfinished, idle WPs whose prerequisites are satisfied and blockers are MERGED.
Launch independent ready WPs concurrently. Use one fresh implementer per WP.
Branch from the current integration tip. Use `autopilot-wp/<spec-slug>/WP-NN-<slug>` and one isolated worktree per WP.
Without worktrees, serialize branches in a clean checkout. Without subagents, work sequentially in fresh contexts where available.
Disclose any missing isolation or context separation. Never pretend to dispatch.

Give each implementer only the approved spec, its WP, repository context and this brief:

```text
Work on your assigned branch only. Stay within Scope, Preconditions and Acceptance Criteria.
Preserve every inherited constraint. Use only confirmed public seams. Add no unapproved behavior or fallback.
For unchanged behavior, find an existing assertion that directly protects it.
For new behavior or a fix, demonstrate the intended failure before the change and success afterward.
Extend existing cases when possible. Do not add redundant checks just to create a test.
Keep permanent protection for hard constraints and distinct repeatable regressions. Follow the agreed retention for other checks.
Preserve temporary command, inputs, expected result and actual output. Never delete existing coverage or weaken expectations.
Run focused checks for this WP. Do not repeat the full suite unless the project explicitly requires it.
Commit only this WP. Return commit SHA, changed paths, decisions with reasons, commands, evidence, elapsed time and exit codes.
Do not push, reset or modify integration.
Import integration into your branch only for an assigned conflict or failed merge check.
```

- Apply existing decisions first. Under Always, disclose delegated choices and reasons. General delegation never overrides Ask First or Never.
- For an unresolved product choice, block only the affected WP and its dependents. Continue independent work.
  Report the missing decision and impact once. Do not ask the user to approve an unauthorized addition. Return it for removal.
- After a decision, update the approved spec first. Revise only affected WPs. Stop stale work and revalidate affected completed results.
  If the approved spec cannot be updated, keep those WPs blocked.
- Check each returned commit, scope and focused evidence. Merge its verified SHA into integration. Only the coordinator merges there.
  If a merge conflicts, abort that merge attempt. Send the conflict to its owner for resolution on the WP branch.
  After merging, run that WP's seam tests on integration. Mark MERGED only if they pass.
  Capture the integration SHA, focused output and exit code before dispatching dependents.
  For a red merged result, keep history. Request a corrective commit. Merging the same SHA again cannot repair code.
- Recompute readiness after each integration. If unfinished work cannot proceed, report HOLD with unresolved IDs and evidence.
- For a plan only, state the integration and WP branch paths, dispatch order, merge checks and full command.
  Report worktree and fresh context support separately as available, unavailable or UNKNOWN.
  State who will perform the four-block review and any loss of independence. Never claim execution.

## Phase 2 — Verify the landing

After every WP is MERGED, follow the same steps on first run and resume.

1. Verify the current integration branch, HEAD and clean worktree. Compare them with the last report.
2. Collect `git diff <base>...HEAD` and `git log <base>..HEAD --oneline`.
3. Run the required full command once on this target. Reuse only complete results for identical inputs, command and environment.
   Compare again immediately before reuse. An optional reminder can flag a change. Silence never proves a match.
4. Record command, HEAD, environment, duration, raw output, pass/fail/skip counts and exit code.
   Recheck HEAD and worktree. Discard stale evidence and verify any new target.

Use the same brief for dispatch and an interrupted review. Give the next operator all three lines.

```text
Reviewer — Fresh read-only subagent independent of implementation. Only the four evidence blocks. Exclude style and general code review.
Inputs — Range, actual diff, spec, WPs, tests, delegated choices and merge log.
Evidence — Raw focused outputs at each integration SHA, manual output and final full output. Exclude implementer conclusions.
```

Identify missing inputs. Restrict Claude to Read, Grep and Glob.

Without a separate reviewer, apply the same four blocks read-only. Disclose non-independence and any code you wrote.
For each finding, cite a location and risk or report UNKNOWN.

1. **Spec ↔ Evidence** — List HCs before remaining requirements and criteria. Link each to its test file:line or command and result.
   OK needs a direct passing assertion at the approved seam. Suite totals alone cannot prove a row.
   MANUAL requires approved one-time evidence matching the expected result. Never replace required automation.
   NEEDS ACCEPTANCE applies only to a user-confirmed matrix mark `Not testable: operating rule` or `Not testable: external premise`.
   For each, state the ID, reliance and failure impact. Do not exempt observable software behavior, including hard or slow tests.
   Otherwise mark MISSING and explain the gap. Only the user can confirm a new exception in the spec.
2. **Unrequested Assumptions** — Identify unauthorized defaults, product decisions, fallbacks and additions with file:line. Otherwise write NONE.
3. **Seam & Boundary Check** — Identify bypasses, ownership changes, weakened checks and authority violations. Otherwise write NONE.
4. **Human Verify** — Give one or two specific file:line targets and risks. Include the Learn Ledger handoff below.

## Phase 3 — Repair and report

- Route missing evidence to verification. Return violations or defective code to the responsible WP. Reopen affected dependents.
  Recheck the repaired result through integration and landing. Keep the reviewer read-only.
- Allow at most two corrective attempts per WP across build and landing. Count verification retries too. Preserve counts across resume.
  At exhaustion, stop automatic retries. Report HOLD with the owner, evidence and the decision the user must make.
  Only the user can authorize further attempts. Preserve the count and all scope limits.
  Also report HOLD for unresolved decisions or failures with no responsible WP.
- A failed or unrun full command blocks LANDED, including pre-existing failures. Preserve the evidence and distinguish baseline failures.
- LANDED requires a successful full run on the final target, a completed review and clean blocks 2–3.
  Every testable row must be OK or authorized MANUAL. NEEDS ACCEPTANCE alone does not block LANDED.
  It cannot clear missing evidence or a failed gate. LANDED applies to integration only. Leave acceptance and merge to the user.
- Even in short status updates, name the milestone actually verified. Report any missing review explicitly.
  A merge and passing tests alone do not establish delivery. Never announce overall completion with an open gate.

For every full report, including HOLD and resume, copy this template before filling it.
Keep each top-level field once, in this order. Keep the WP table. End with Published, then Next.
Check the field order before sending. Use NOT RUN for skipped steps.

```text
## autopilot · <slug> · LANDED | HOLD
Integration — <branch, original base...HEAD, planning commits and current worktree status>
Spec — <approved revision and affected IDs with their source wording or UNKNOWN>
Isolation — <batches, worktrees and reviewer independence>
| WP | Status | SHA | Attempts used | Focused evidence or blocker |
| --- | --- | --- | --- | --- |
| <ID> | <status> | <commit> | <n/2> | <command, output, duration and exit> |
Decisions — <delegated choices and reasons, outstanding questions, Needs your acceptance with IDs and risks or NONE>
Full run — <PASS, FAIL or NOT RUN> · <tested HEAD, command, output, duration, exit or missing evidence>
Review — <four blocks verbatim or NOT RUN with reason and the Reviewer, Inputs and Evidence lines>
Published — <requested URL or NONE>
Next — <HOLD: owner, budget, user decision if required and resume steps | LANDED: learn-ledger candidates and user merge decision>
```

For a landing HOLD, state how to reach and confirm a clean current HEAD in Next.
Require the full check there for missing or stale evidence. At the retry limit, describe these steps without executing them.
Without execution or reusable proof, report Full run as NOT RUN. Separate any earlier unverified claim.
Use UNKNOWN for missing details and N/A for inapplicable fields. Never infer a requirement from a label.
Use the label `Learn Ledger · Accepted without deep review` in Next. List Human Verify, MISSING and NEEDS ACCEPTANCE
as candidates. Never infer acceptance.
