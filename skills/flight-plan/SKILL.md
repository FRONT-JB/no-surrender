---
name: flight-plan
description: Turn an agreed interview, plan or discussion into one executable spec, published as a GitHub issue. Confirm verification boundaries, validate prerequisites and preserve constraints. Invoke explicitly with /flight-plan or $flight-plan.
disable-model-invocation: true
---

# Flight Plan

The latest approved spec owns current decisions. Read the user's source, current spec, glossary, ADRs, relevant code and tests.
Do not reopen settled decisions. Write the issue title, headings and body in the user's language.
Preserve exact user constraints and UI copy. Keep report labels in English. Use one idea per sentence.

## Before writing

1. Identify the source. Prefer the final grill-back table and constraint block. Otherwise use explicit user statements.
   If only a prior draft exists, check its internal consistency. Disclose that the original source is unavailable.
   Do not infer decisions from missing context or mark an unapproved draft as approved.
2. Trace each requirement through real data, states, interfaces, permissions, failures and existing behavior as applicable.
   Identify how the system distinguishes affected inputs. A rule without a usable discriminator needs a prerequisite.
   For each prerequisite, cite an existing fact or an explicitly agreed deliverable. Check dependencies for conflicts.
3. If a required product choice is missing, stop before publishing.
   Report the blocked requirement, evidence and one unresolved decision. Return only that question to grill-back.
   Missing source alone does not block an internal review.
   Exact constraint text is settled. If a term has two readings, note the one you will use beside the seam, so that the user
   can correct it. Do not turn it into a question. A missing choice blocks publication, not the seam proposal. Put both in one reply.
4. Before writing prose, propose one to three public test boundaries (seams). Include ID, location, contract, evidence and blind spots.
   Use the supplied evidence. If code is unavailable, still propose the known boundary and mark unread details `UNKNOWN`.
   Prefer the least costly existing boundary that proves the contract. Use measurements when available. Label unknown costs `UNKNOWN`.
   Prefer the higher public boundary on a tie. Explain the setup and coupling cost of a new boundary.
   Preserve real integration evidence for wiring, permissions, timing and persistence where applicable.
5. Confirm methods and retention together with the seams. In the same request list any human-only operating rules and
   outside guarantees that no repository test, command or code inspection can establish. State the reliance and failure impact.
   Separate the observable software obligations. Cost, flakiness and missing tests never qualify.
   Reuse prior explicit confirmation of the same scope. Otherwise wait for confirmation.
   Keep a permanent regression check for each testable hard constraint. Retain other checks for distinct repeatable regression risks.
   Allow temporary checks or manual commands for agreed one-time evidence. Require reproducible steps and output.
   An implementation agent cannot downgrade this agreement.

## Write exactly six sections

The spec is one GitHub issue titled `[Spec] <Feature>`. Never write a spec file in the project.
Derive a kebab-case slug from the title. Keep existing identifiers stable. Refer to the spec by its issue number.
Translate the headings, labels and table headers below. Keep their order and numbers.
Tools read these exactly, so keep them in English: the `- Slug — ` line, the `grill-back` source name, IDs,
the constraint categories `Ordering`, `Negative` and `Numeric / Bounds`, the source tokens `User`, `assumed` and `Delegated`,
and the two `Not testable` marks.

```markdown
# <Feature>
- Slug — <slug>
- Source — <grill-back, discussion or existing spec and relevant references>
- Repo context — <only supporting glossary or ADR paths for this plan, or None>

## 1. Intent
- Problem — <user problem>
- Expected outcome — <observable result>
- Success criteria — <measurable threshold or condition>

## 2. Decisions
| Decision | Rationale | Applicable conditions | Source |
| --- | --- | --- | --- |
| <current choice> | <reason or UNKNOWN> | <scope> | <User, assumed or Delegated and authority> |

## 3. Hard Constraints
- HC-1 · Ordering: <verbatim>
- HC-2 · Negative: <verbatim>
- HC-3 · Numeric / Bounds: <verbatim>

## 4. Boundaries
- Always — <authorized actions>
- Ask First — <actions requiring specific approval>
- Never — <prohibited actions>
- Out of Scope — <excluded work>
- Uncovered cases — <default when the spec is silent>

## 5. Verification
| ID | Seam | Method | Evidence | Retention |
| --- | --- | --- | --- | --- |
| S-1 | <public location and contract> | <Unit, Integration, E2E or Manual> | <command and expected proof> | <Permanent or Temporary> |

## 6. Acceptance Matrix
| ID | Requirement | Preconditions | Expected outcome | Verification |
| --- | --- | --- | --- | --- |
| HC-1 | <constraint reference> | <fact or planned dependency> | <observable result> | S-1 |
| R-1 | <requirement> | <fact or planned dependency> | <observable result> | S-1 |
```

Use `None` for empty constraint categories without assigning an ID. Assign one HC ID per actual constraint.
Copy the text after each category label exactly, in the language the user used. Never soften, reorder or merge constraints.
Write each calculation or state rule as one general sentence. State which input wins when two disagree. Examples do not replace the rule.
Fill Uncovered cases from the user's words. If the user gave no default, propose "keep the current behavior and report the case".
Confirm it with the seams. It never overrides Ask First or Never.
Mark unreasoned user choices `assumed`. Identify delegated decisions and their reasons. Bare delegation cannot authorize Ask First or Never.
Apply corrections only to the affected scope. Do not resurrect superseded values.
For a user-confirmed exception only, put `Not testable: operating rule` or `Not testable: external premise`
in the matrix Verification cell. Record the reliance and impact in that row. Keep the HC text verbatim.
All other rows require a confirmed seam. If a boundary misses the outcome, return to seam confirmation.
Never test an internal bypass. Do not create dummy seams or exemption rows for missing evidence.

## Loss check and publication

Before publishing, compare every source constraint and requirement with the draft.
Require exact text, one matrix row per ID, resolved prerequisites and only confirmed, used seams.
Match each exception to its user confirmation. A proposed exception alone cannot pass this check.
Check every decision, boundary and exclusion against the source. Correct defects before publishing.
If updating a spec, identify affected waypoints, including completed ones. Require their revision and revalidation before dispatch.

Then publish:

1. Read the target with `gh repo view --json nameWithOwner,visibility` and the account with `gh api user --jq .login`.
   For a public repository, name both and ask before publishing. Reuse an approval already given for this spec.
2. Never publish secrets, personal data or the interview transcript.
3. Create the issue with `gh issue create --title "[Spec] <Feature>" --body-file -`. Pass the body on standard input.
   To revise a spec, use `gh issue edit <number> --body-file -`. Do not create a second issue.
4. If gh fails, report BLOCKED with the error and show the body in chat. Do not fall back to a project file.

For a spec in an older `.no-surrender/specs/` file, publish its approved content. Leave the file for the user to remove.
Write no product code. Output only the applicable report. Never claim a save without a successful command.

```text
## flight-plan · <slug> · SAVED | BLOCKED | REVIEW
Source — <source>
Spec — <#number and URL, or NOT RUN>
Coverage — <constraint and matrix counts, seam IDs and locations, confirmed exception IDs or NONE>
Loss check — <missing, blurred, reworded, invented counts or UNKNOWN — internal check only>
Affected work — <IDs or NONE>
Next — </waypoints #number, unresolved decision or source needed>
```

A recovery note cannot approve a spec. If a local hook requests a handoff receipt, issue it only for the same interview,
after successful publication, a zero-loss check and handoff to waypoints. Keep manual checkpoints intact.
For REVIEW or BLOCKED, do not hand off to implementation. Never start the next skill automatically.
