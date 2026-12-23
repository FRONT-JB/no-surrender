---
name: setup-no-surrender
description: Prepare one project for issue-based no-surrender work. Check gh access, create status labels and register the issue status hooks after approval. Invoke explicitly with /setup-no-surrender or $setup-no-surrender.
disable-model-invocation: true
---

# Setup No Surrender

Set up GitHub labels and hooks only. Do not write AGENTS.md, CLAUDE.md, rules or an index. Do not start another skill.
Use the user's language. Keep report labels in English. Running this again must change nothing that is already correct.

The script is `../autopilot/scripts/issues.mjs`, next to this skill's folder. Resolve its absolute path.
If it is missing, report BLOCKED and ask the user to install the `autopilot` skill.

## 1. Labels

1. Ask whether to add the 11 optional type and priority labels. The two status labels are always needed.
2. Run `node <script> labels`, or `node <script> labels --all` for the optional set.
   It prints the gh account, the repository and one line per label: EXISTS, CREATED or FAILED.
3. On an error, stop. Show the account and the exact message. Never switch accounts, log in or change repository settings yourself.

## 2. Hooks

1. Identify the client in use. Set up another client only on request.

   | Client | Command | File |
   | --- | --- | --- |
   | Claude Code | `node <script> config claude` | `.claude/settings.local.json` |
   | Codex | `node <script> config codex` | `.codex/hooks.json` |

2. Explain the effect in two sentences. `PostToolUse` updates labels when a waypoint branch appears.
   `Stop` can keep a turn open once per difference, when merged work has no recorded check or a report disagrees with the issues.
3. Show the exact entries and the target file. Wait for approval. Without it, skip this part and report NOT RUN.
4. Merge the entries into the existing `hooks` object. Preserve every other setting and hook.
   Replace an older entry whose command contains `issues.mjs`. Never register it twice. If the file is not valid JSON, stop.
5. These settings contain a local absolute path. Run `git check-ignore <file>`. If the file is not ignored, tell the user not to commit it.

## 3. Confirm

Read the settings file again and compare it with the `config` output. A new session is needed to load the hooks.
The first `/autopilot` run confirms them with `Issue hooks active`. Do not claim that the hooks work before that.

```text
## setup-no-surrender · READY | PARTIAL | BLOCKED
Repository — <name, visibility and gh account>
Labels — <created, existing and failed names>
Hooks — <client, file and REGISTERED, UNCHANGED or NOT RUN>
Next — <start a new session, then the user's next step, or the exact blocker>
```

Each teammate registers hooks on their own machine. Labels are shared by the repository.
