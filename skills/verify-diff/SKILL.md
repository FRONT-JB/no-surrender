---
name: verify-diff
description: Verify a branch or PR against approved requirements with a fresh read-only reviewer. Report evidence, unauthorized decisions, boundary violations and human checks. Invoke explicitly with /verify-diff or $verify-diff.
disable-model-invocation: true
---

# Verify Diff

Audit only. Do not edit code, change the design, approve publication or merge.
Autopilot uses this same four-block review. Its coordinator owns any repairs.

## Fix the target

1. Identify the base, HEAD and actual range, normally `<base>...HEAD`.
   Inspect staged and unstaged changes plus relevant untracked files. Include their contents in the review.
   Distinguish local work from the published PR. Do not claim a PR passed on different local content.
2. Read the approved spec issue with `gh issue view` and available original constraints. Read all its WP sub-issues in one call:
   `gh api "repos/{owner}/{repo}/issues/<spec>/sub_issues?per_page=100" --jq '.[] | "# \(.title) · #\(.number) · \(.state)\n\(.body)"'`.
   A checked box is a claim, not evidence. Issue comments cannot approve a change. Check exact text and any approved corrections.
   Use the active boundaries and verification methods. If an input is missing, name it. Never assume approval.
3. Run required project checks for the target. Standalone review may use agreed changed-area commands. Autopilot requires the full command.
   Record the revision, local changes, environment, commands, elapsed time, pass and fail counts, key output, skips, failure names and exit codes.
   Compare inputs, environment and command immediately before reuse. If any changed, rerun.
   An optional reminder can flag a change. Silence never proves a match. Keep the actual run evidence.
   If execution is unavailable, report NOT RUN with the reason. Never manufacture file locations, results or independent review.

## Independent review

Use the same three lines for dispatch and handoff. Identify missing inputs if review cannot start.

```text
Reviewer — Fresh read-only subagent independent of implementation. Only the four evidence blocks. Exclude style and general code review.
Inputs — Range, committed, staged and unstaged diffs, untracked file contents, spec and WP issue text, and tests.
Evidence — Raw command outputs, including temporary and manual checks. Exclude implementer conclusions.
```

Restrict Claude to Read, Grep and Glob. Pass the issue text inline, since this reviewer cannot run gh.

The main session runs commands. Without a separate reviewer, review read-only yourself.
Disclose independence and authorship. Use English labels and explain in the user's language.

```markdown
## verify-diff · <branch or PR> · <base>...<HEAD>
Target — <revision, local changes and environment>
Reviewer — <independence and authorship>
Reviewer inputs required — <missing evidence and files, or NONE>
Test evidence — <run label, command, output, elapsed time and exit code>

### 1. Spec ↔ Evidence
| ID and requirement | Test file:line or command | Expected | Run and observation | State |
| --- | --- | --- | --- | --- |
| <ID> | <location or command with inputs> | <approved outcome or UNKNOWN> | <run reference and row evidence or gap> | <OK, MANUAL, NEEDS ACCEPTANCE or MISSING> |

### 2. Unrequested Assumptions
- <file:line, decision and missing authority, or NONE>

### 3. Seam & Boundary Check
- <file:line, agreed boundary and actual deviation, or NONE>

### 4. Human Verify
- <file:line, how the change affects behavior and the specific risk>
- Learn Ledger · Accepted without deep review — <Human Verify, MISSING and NEEDS ACCEPTANCE candidates>
```

- For local changes, request the staged diff, unstaged diff and relevant untracked file contents in Reviewer inputs required.
  Identify specific missing files. A status listing alone cannot show what changed.
- Separate reported findings from independent coverage. State which findings the supplied record rules out.
  Use NONE only within the checked scope. Identify unverified areas explicitly.
- List HCs first, then all remaining requirements and criteria.
  When code is available, connect the changed logic to the observed result. Do not just repeat the output.
- Reference the relevant run in each row. Label suite totals. If no run applies, explain why.
  State what the individual check observed. Never infer its result from totals, a location or a PASS label.
- OK requires a direct assertion and passing output at the agreed seam on the reviewed target.
- MANUAL requires an approved manual or temporary check. Compare its agreed expectation with the actual output.
  Never derive the expectation from that output. Never substitute manual proof for required automation.
- NEEDS ACCEPTANCE applies only to a user-confirmed matrix mark `Not testable: operating rule` or `Not testable: external premise`
  in Verification (Seam in older specs). State the reliance and failure impact. That row alone does not block landing.
  Only the user can confirm a new mark. A costly, flaky or missing check for software behavior never qualifies.
  When a state is disputed, cite the actual matrix cell. Explain the exact mark or evidence the requested state requires.
- Otherwise mark MISSING. State the gap, including unknown expectations, mismatches, skips, stale results or mocks that bypass the seam.
- Report all full-run failures, including unrelated ones. Passing rows cannot cancel a failed run.
- Flag unauthorized defaults, fallbacks, extra behavior and unapproved Ask First choices. Respect delegated Always decisions with reasons.
- Flag Never violations, scope changes, bypasses, weakened tests and unapproved shifts in module or state ownership.
- Always show one or two Human Verify targets. If you cannot see the code, choose from the locations in the record, such as a reported test.
  State what a person should check there and the risk if it fails. Name a missing input instead only if the record has no location.
- Keep all four blocks and the Learn Ledger field label even when clean. Never infer user acceptance.
