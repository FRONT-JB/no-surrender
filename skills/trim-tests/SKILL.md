---
name: trim-tests
description: Audit existing tests for slow feedback, duplicated checks, and avoidable setup. Improve, consolidate, or remove tests within the requested scope while preserving regression detection. Invoke explicitly with /trim-tests or $trim-tests.
disable-model-invocation: true
---

# Trim Tests

Reduce the time people wait for a reliable result. Test count is a diagnostic, never a target.
Run independently of implementation and landing verification.

## Scope

- Default to a read-only audit using existing code and reports. Run tests only for requested measurements, verification or changes. Honor any execution limits.
- Apply only requested edits. A request to improve tests permits rewriting them. Remove cases only when the request covers removal or consolidation. A request to remove proven duplicates is sufficient.
- Use the project's agreed requirements, test boundaries, and required checks. Include the spec, waypoints and Hard Constraints when available. If a change requires a policy decision, leave that case intact and state the decision needed.

## Find the cost

1. Trace the actual test entry points, discovery rules, fixtures, retries and CI calls. Identify repeated runs of the same checks on unchanged inputs.
2. Match reports to the tested revision, command, environment and worker count. Separate queue/setup time, waits, test bodies and retries where observable.
3. Distinguish time to first relevant failure, elapsed time to finish required checks, and summed test durations. Never convert cumulative seconds into promised wall-clock savings.
4. Prioritize measured bottlenecks. If timings are missing, report unknowns and the smallest useful measurement. If shared setup dominates, address it before pruning cases. Whenever you point to shared setup as the thing to measure or reduce, also state what must stay isolated between tests (for example, each test's own data or a rollback). Shared state can hide failures or create new ones.

## Classify the existing tests

For each candidate, identify its location, input partition, observable outcome, real dependencies and the fault it detects. Cite the surviving test and assertion for every proposed removal.

| Decision | Evidence and action |
| --- | --- |
| Keep | Protects a distinct failure, boundary, or integration. A matching title or coverage line proves no equivalence. |
| Improve | Preserve the check. Replace blind waits with observable completion, reduce setup, or isolate expensive work. Preserve delayed failures and test isolation. |
| Consolidate | Cases share a contract and setup. Preserve each distinct input, expected result and failure identity. Keep independent failures independently runnable. |
| Remove | A retained check covers every obligation under equivalent conditions. Without the fault evidence below, classify it as Undecided. |
| Undecided | Missing evidence, an unexplained failure, flakiness, or conflicting contracts. Keep the case and state what would resolve it. |

A fast test may own a rule while a real integration test proves the wiring. Preserve real UI, persistence, permission, concurrency and timing checks where those boundaries matter. Preserve permanent coverage for every existing hard constraint. Never use a manual check as its sole replacement.

## Apply and verify

- Establish the baseline before editing. Preserve existing failures and user changes. Work on one independently verifiable group at a time.
- Before replacing, merging or removing a check, compare it with the surviving checks on a known failing revision or a reversible fault in an isolated copy. Both versions must catch the intended failure for each distinct obligation. Confirm both pass on correct code. If you cannot show this, keep the original. When you reject a replacement, state in `Retained check or blocker` what the next attempt must show: the fault it must fail on, and a pass on correct code.
- A shorter fixed wait is a replacement too. A wait that proves nothing else happens detects late faults up to its full length, so probe it with a fault that lands just before the original wait ends. If the original fails and the new version passes, restore the original wait and classify the test as Undecided, stating the detection the user would give up. Reporting the lost detection does not make the change acceptable. To cut a wait without losing detection, use fake timers or an observable end state where the code supports it.
- Keep fault probes out of the deliverable. Never weaken assertions, suppress failures, add skips, or narrow required discovery to claim a speedup.
- Run the affected checks and verify discovery after the change. Compare failures, skips and required coverage. If evidence regresses or is inconclusive, undo only your unverified edits to that group.
- Compare equivalent runs. Report overall speed only from comparable complete runs. Keep repository-required checks intact. Report unrun checks explicitly.

## Fixed report

Use this Markdown template for every final report, including partial and blocked work.
Keep all labels, columns and rows in this order. Replace every placeholder. Output only the report, without the code fence.
Repeat only the data rows in sections 3 and 5. If a table has no entries, fill one row with `NONE`.

```markdown
## trim-tests

### 1. Scope
- Mode — <Audit or Apply>
- Revision — <baseline and result identifiers>
- Scope — <tests and exclusions>
- Result — <main finding or reason for stopping>

### 2. Test counts
| Keep | Improve | Consolidate | Remove | Undecided | Unexamined | Total |
| --- | --- | --- | --- | --- | --- | --- |
| <n> | <n> | <n> | <n> | <n> | <n> | <n> |

### 3. Decisions
| Test | Decision | Evidence | Retained check or blocker | Actual change |
| --- | --- | --- | --- | --- |
| <file:line or group> | <decision> | <observed behavior or cost> | <file:line and assertion or reason> | <completed action> |

### 4. Timing
| Metric | Before (s) | After (s) |
| --- | --- | --- |
| First relevant failure | <value> | <value> |
| Required checks elapsed | <value> | <value> |
| Sum of test durations | <value> | <value> |

### 5. Verification
| Source | Command or record | Key output | Exit code |
| --- | --- | --- | --- |
| <Saved or Current> | <command or report ID> | <counts and key lines> | <code> |

- Missed failures — <misses and, for replacements, both correct-code and fault checks required for acceptance>
- Unrun checks — <checks and reason>
- Next action — <one immediate instruction to address the first blocker or next task>
```

- Use ASD-STE100 principles for prose. Use active voice and one idea per sentence. Limit each sentence to 20 words.
- Use one term per concept. Put conditions first. Use the imperative for the next action. Preserve code and raw evidence.
- Keep labels and decision names in English. Write explanations in the user's language. Escape pipes inside cells.
- Use `UNKNOWN` for missing evidence, `NOT RUN` for unexecuted checks, `N/A` for inapplicable fields and `NONE` for confirmed absence.
- Use `Audit` for analysis and `Apply` for requested edits, even if blocked. In an audit, set Actual change to `NONE`.
- Count each original test once. Use the first five labels in Test counts as decisions. Group identical findings with counts.
- If you cannot inspect any tests or records, put `UNKNOWN` in all seven count cells.
- Use seconds for timing. Use `UNKNOWN` for a missing baseline measurement. Reserve `NOT RUN` for check status.
  If no change was attempted, use `N/A` in After.
- If a run passed without a relevant failure, use `N/A` for its first failure time.
- End the reply with Next action. Give one action or `NONE`. Add no note or heading after it.
- Check the layout and reconcile known counts. Never substitute zero for missing data.
