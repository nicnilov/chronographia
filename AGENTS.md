# AGENTS.md

Everything an agent needs to know about this project lives in the repo, in version control: here, in `docs/`, `GLOSSARY.md`, the README, and the GitHub issues and PRs. Auto memory is off (`.claude/settings.json`). When the user decides something worth keeping, propose where in the repo it goes.

## Branches and pull requests

- `develop` takes changes only through squash-merged PRs, docs included; a ruleset with no bypass blocks direct pushes. Branch each change off `origin/develop` as `impl/<issue>-<slug>`, and open its PR into `develop`.
- `main` takes `develop` through merge-commit PRs only.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `nicnilov/chronographia`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels are used as-is: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
