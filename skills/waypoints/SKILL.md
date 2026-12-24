---
name: waypoints
description: Split an approved spec issue into independent, verifiable waypoint sub-issues with prerequisites, verbatim constraints and coverage checks. Invoke explicitly with /waypoints or $waypoints.
disable-model-invocation: true
---

# Waypoints

Read the approved spec with `gh issue view <number>`. Without a number, ask which spec. Check actual interfaces, data, tests and boundaries.
Do not redesign or invent scope. An interview checkpoint, an unapproved draft or an issue comment cannot authorize work.
For an approved older matrix, read Seam as Verification. Preserve its IDs and explicit marks. Ask about ambiguous mappings only.
Write issue titles, headings and body in the user's language. Preserve user text. Keep report labels in English.

## Decompose

- Produce the smallest independently verifiable end-to-end behavior per WP.
- Prefer vertical slices. Order real dependencies before consumers. Avoid artificial edges between independent tasks.
- Add a blocker only for required output, data, state or an interface that another WP supplies.
- Mark a decision OPEN only if the spec, its rules and its Uncovered cases default leave a criterion undecidable.
- Distinguish a missing decision from a planned deliverable. Name the owner of each planned prerequisite.
- Confirm that each WP can proceed within its authority at its approved public seam.
- Map each matrix row to an owner. Preserve every relevant constraint, including shared ones.
- Carry a confirmed `Not testable: operating rule` or `Not testable: external premise` verbatim on its owning WP.
  Name the reliance and user acceptance at landing. Do not invent a seam or create an implementation task solely for that row.
  If no code owns it, list it for the coordinator in Coverage. Only the approved spec can grant this exception.
- Reuse existing checks for unchanged behavior. Extend them for new cases. State the distinct failure each retained check protects.
- Keep the agreed method and retention. Never replace a required integration with a mock.
- For changed decisions, update affected WPs and downstream criteria only. Preserve IDs. Reopen affected completed work.
  Report stale or conflicting issues. Never silently dispatch obsolete instructions.

## Write the issues

Create one sub-issue per WP under the spec issue. Never write waypoint files in the project.
Title it `WP-NN — <Title>`. Start at 01. Use exactly five sections. Translate the headings and labels below.
Keep their order and numbers. Keep IDs and the `Not testable` marks in English.
The issue relation holds the blockers. Do not repeat them in the body.
For a preview, show each title and its blockers above its body in dependency order. Do not dispatch drafts.

```markdown
# WP-01 — <Title>

- Spec — <#number>
- Target Seam — <S-ID and public location>

## 1. Scope
- <observable behavior and limits>

## 2. Preconditions
- Decisions — <confirmed choices or OPEN with the missing decision>
- Data — <evidence or supplying WP>
- Interfaces — <evidence or supplying WP>
- Authority — <applicable boundaries and delegation>

## 3. Inherited Hard Constraints
<exact HC lines with IDs, or None>

## 4. Acceptance Criteria
- [ ] <HC-ID or R-ID> <input, condition and observable result>

## 5. Verification
- Method — <approved method and retention>
- Existing coverage — <file:line and assertion or NONE>
- Required evidence — <focused command and expected proof>
```

Use one checkbox per ID within a WP. Autopilot updates checkboxes by ID.
If one ID needs several checks, split it as `HC-1a` and `HC-1b`. End a confirmed exception row with its exact mark.
Use precise conditions and numbers for testable criteria. Avoid vague criteria. Do not copy unrelated constraints.
Keep full-suite commands out of WP instructions unless the project requires them per WP. Autopilot owns the final full run.
Use only the three Verification fields above. Include distinct new regression risks in Required evidence.
Use `N/A` for inapplicable prerequisites. Use `OPEN` for unresolved inputs. Do not hide an open decision behind a WP number.

## Check, publish and report

1. Match every HC ID and its exact text to at least one owner.
2. Check every approved seam is used. Match each criterion to its matrix seam or exact confirmed exception.
3. Cover all matrix IDs, including R rows. Check each WP has at least one measurable criterion and evidence.
4. Reject duplicate IDs, missing blockers, self-dependencies, cycles and graphs with no root.
5. Mark WPs with open prerequisites and their dependents blocked. Report the exact dependency.
   Keep independent WPs eligible. Only start a consumer when its supplier has merged and passed checks.

Correct mapping errors before publishing. For a read-only review, show the actual gaps without changing the plan.
If a graph or coverage error remains, report HOLD and stop. Show each uncovered ID as MISSING.
Use READY for complete plans with normal dependency waits. Use PARTIAL only for unresolved prerequisites with independent eligible work.
Hand off eligible IDs only. Report HOLD if none can start.

Publish only after the checks pass:

1. List the existing sub-issues:
   `gh api "repos/{owner}/{repo}/issues/<spec>/sub_issues?per_page=100" --jq '.[] | [.number, .state, .title] | @tsv'`.
   Read only a matching WP that needs an edit, with `gh issue view <number> --json body,blockedBy`. Update it with `gh issue edit`.
   Change blockers with `--add-blocked-by` and `--remove-blocked-by`. Preserve its checked boxes. Never create a duplicate.
2. For a public repository, ask before publishing unless the user already approved it for this spec.
3. Create suppliers before consumers, so that each blocker already has a number:
   `gh issue create --title "WP-NN — <Title>" --parent <spec> --blocked-by <numbers> --body-file -`.
   Omit `--blocked-by` for a root.
4. If a command fails, stop. Report the created issues and the error. Resume from step 1.

For approved older files under `.no-surrender/waypoints/`, publish their content the same way. Leave the files for the user to remove.

```text
## waypoints · <slug> · READY | PARTIAL | HOLD
Issues — <WP IDs with #numbers and publication status>
Graph — <edges, roots and each blocked WP's reason>
Coverage — HC <n/N> · seams <n/N> · matrix <n/N> · not testable <IDs or NONE>
| Matrix ID | Target Seam | Owner WPs |
| --- | --- | --- |
| <one HC or R per row> | <S-ID or exact approved mark> | <owner WPs, coordinator or MISSING> |
Next — <eligible IDs> · /autopilot #<spec>
```

Put evidence and its limits in Issues or Coverage. End the report with Next.
For HOLD, replace the handoff with the blocking reason. Never claim an unobserved write or start implementation.
