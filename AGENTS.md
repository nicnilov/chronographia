# AGENTS.md

Everything an agent needs to know about this project lives in the repo, in version control: here, in `docs/`, `GLOSSARY.md`, the README, and the GitHub issues and PRs. Auto memory is off (`.claude/settings.json`).

## Recording what the user says

Whatever the user says that is worth keeping goes into the repo, where every session sees it:

- a term → `GLOSSARY.md`
- a decision made that passes the ADR bar → `docs/adr/`
- a change to the design → the spec issue (propose the amendment)
- anything else: a direction, a constraint, an open question → `docs/design-notes.md`

A ticket or PR comment links to the entry rather than being its only copy. Propose the entry when the user says it, and record it once they agree.

@docs/design-notes.md

## Branches and pull requests

- `develop` takes changes only through squash-merged PRs, docs included; a ruleset with no bypass blocks direct pushes. Branch each change off `origin/develop` as `impl/<issue>-<slug>`, and open its PR into `develop`.
- `main` takes `develop` through merge-commit PRs only.
- A PR from outside the project is handled as `CONTRIBUTING.md` says: one without a triaged ticket is reviewed, and closed with the findings in a comment.

## Models and delegation

The main session runs on Opus (`"model": "opus"` in `.claude/settings.json`), and so does every ticket session that `start-tickets` launches. It plans, writes specs and tickets, reviews, and makes the decisions. Hands-on work goes to the agents in `.claude/agents/`:

| Agent | Model | Use for |
| --- | --- | --- |
| `scout` | Haiku | Finding code, mapping a ticket to files |
| `checker` | Haiku | Running typecheck, test, lint and format checks, and summarising failures |
| `implementer` | Sonnet | Routine tickets, clean merges, applying a given list of review fixes |
| `implementer-opus` | Opus | Complex work: any of the criteria below |

Use `implementer-opus` when the work meets **any** of these:

- Interaction or rendering behaviour: pointer, drag, zoom, gesture or wheel handling, animation, layout or coordinate geometry, and the tests that drive it.
- Ordering or state over time: async flows, concurrency, caching, windowed or incremental queries, state machines.
- A module seam or public API: designing or changing an interface between modules or packages, or work that spans several packages.
- Anything an ADR should cover, or that changes how GLOSSARY.md terms map to code.
- Debugging a failure whose cause is not yet known.
- A merge with conflicts.
- A previous `implementer` attempt failed, or reported "needs implementer-opus".

Otherwise use `implementer`. When unsure, use `implementer-opus`. When a skill asks for a subagent, follow the skill's instructions for the workflow (branches, commits, merges, where notes go); this table only picks the model. `scout` is for codebase lookups only: research, external docs and design exploration go to an agent started without a named type, which runs on Opus. Agents started without a named type inherit Opus. `code-review` and its reviewer subagents always stay on Opus.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `nicnilov/chronographia`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
