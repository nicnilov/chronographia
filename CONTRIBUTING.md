# Contributing

chronographia is built from a written spec, issue #1, broken into tickets in GitHub Issues. Every change starts from a ticket that has been triaged.

## Proposing a change or reporting a bug

Open an issue. Describe what you're trying to do or what went wrong, and what you expected. New issues are labelled `needs-triage` until a maintainer evaluates them.

## Pull requests

A pull request needs a triaged ticket: one labelled `ready-for-agent` or `ready-for-human`. A ticket labelled `needs-triage` has not been designed yet, and code written against it may not match what the design becomes.

A pull request for a ticket that isn't triaged, or with no ticket at all, is not merged. It is reviewed and closed, with the review's findings left in a comment, so they can help when the ticket is specified.

For a triaged ticket:

- Branch off `develop` and open the pull request into `develop`. It is squash-merged.
- Name the ticket in the description, for example `Fixes #12`.
- Make sure `pnpm typecheck`, `pnpm test`, `pnpm lint` and `pnpm format:check` pass.
- Test through the library's public API only: mount a Timeline, drive it as a viewer would, and assert on the DOM and on the requests that reach the Data Source. Don't test internal modules directly.
- Use the terms in [GLOSSARY.md](GLOSSARY.md) in code, tests and naming, and avoid the synonyms it lists.

The README covers setup, the dev page and the dev server.
