---
name: start-tickets
description: Start tickets in parallel, one Claude session per ticket in its own herdr worktree, each running implement-spec; and clean those worktrees up once their PRs are merged. Use when the user asks to start, run or launch tickets, or to clean up finished ticket worktrees.
---

# Start tickets

Each ticket gets its own Claude session in its own herdr workspace and git worktree, so the user can switch to it, watch it and answer its questions. Launch every session yourself with the herdr CLI; the user only names the tickets.

Herdr is the terminal multiplexer this project runs in. Confirm `test "${HERDR_ENV:-}" = 1` first; outside herdr, say so and stop. `herdr --skill` and `herdr <group>` print the authoritative CLI reference. Control commands return JSON: read IDs from it.

## Start

1. **Check the tickets.** For each ticket number:
   - It is open and has no open blockers: `gh api repos/nicnilov/chronographia/issues/<n> --jq .issue_dependencies_summary.blocked_by` is `0`.
   - Read it with `gh issue view <n>`, and work out which files it will change.

   Tell the user about blocked tickets and pairs that would edit the same files, and start only the tickets they confirm.
2. **Create the worktree**, from the main checkout:
   `herdr worktree create --cwd <main-checkout> --branch impl/<n>-<slug> --base origin/develop --label ticket-<n> --no-focus`
   after `git fetch origin`. `<slug>` is the ticket title in kebab case, shortened. Read the pane ID from `.result.root_pane.pane_id`.
3. **Install:** `herdr pane run <pane> "pnpm install && echo INSTALL_DONE"`, then `herdr pane wait-output <pane> --regex '^INSTALL_DONE' --timeout 180000`.
4. **Start Claude:** `herdr agent start ticket-<n> --kind claude --pane <pane>`.
5. **Hand it the ticket:**
   `herdr agent prompt ticket-<n> "/mattpocock-skills:implement-spec #<n> — the integration branch is impl/<n>-<slug>, already created off origin/develop and checked out here (push it first), open a draft PR into develop.<extra>" --wait --timeout 20000`
   `<extra>` carries any instructions the user gave for that ticket. A timeout here is expected: the agent is already working. Confirm with `herdr agent get ticket-<n>` that its status is `working`.

Done when every confirmed ticket's agent is `working`. Report a table of session name, branch and worktree path.

## Clean up

Run this when the user says a ticket's PR is merged.

1. For each ticket worktree (`git worktree list`):
   - Its PR is merged: `gh pr list --state merged --head <branch> --json headRefOid`.
   - The PR's head equals the local branch tip.
   - `git -C <path> status --short` is empty.

   Tell the user about any worktree that fails a check, and leave it in place.
2. Remove each worktree that passes with `git worktree remove <path>`, then `git branch -D <branch>`. Close its herdr workspace if one is still open; close only workspaces this skill created.
3. `git fetch --prune origin`, then put the main checkout on `develop` and fast-forward it.

Done when `git worktree list` shows only the main checkout, plus any worktrees the user chose to keep.
