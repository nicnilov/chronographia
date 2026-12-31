# Chronographia

A browser library that shows the history of how something developed (aircraft, photography, ...) as an interactive horizontal timeline. See `GLOSSARY.md` for the domain vocabulary and `docs/adr/` for design decisions.

## Repository layout

A pnpm-workspace TypeScript monorepo:

| Path | Package | What it is |
| --- | --- | --- |
| `packages/core` | `@chronographia/core` | The library: the Timeline, the Data Source interface and all public types. Publishable to npm. |
| `packages/react` | `@chronographia/react` | React adapter. Placeholder only. |
| `apps/dev` | `@chronographia/dev` | Vite dev page for exercising the library by eye. |
| `apps/dev-server` | `@chronographia/dev-server` | TypeScript HTTP server that serves sample data to the dev page. |

## Requirements

- Node 26 or later (the dev server runs TypeScript directly through Node's type stripping)
- pnpm 12 (the version is pinned in the root `package.json`)

## Install

```sh
pnpm install
```

## Test, typecheck and build

```sh
pnpm test        # Vitest in every package (core runs under happy-dom)
pnpm typecheck   # tsc in every package
pnpm build       # core to ESM with type declarations in packages/core/dist, and the dev page bundle
```

## Lint and format

```sh
pnpm lint          # Biome lint over every package, tests included; warnings fail too
pnpm format        # Biome format, rewriting files in place
pnpm format:check  # Biome format without writing; fails on unformatted files
```

[Biome](https://biomejs.dev) does both linting (its recommended rules) and formatting, configured once in `biome.json` at the root. It was chosen over ESLint with typescript-eslint and Prettier because it is one tool and does not depend on the `typescript` package: typescript-eslint supports TypeScript only up to 6.0 and needs TypeScript 6 installed next to 7 for typed linting. Lint runs with `--error-on-warnings`, so a warning fails `pnpm lint` and the hook just as an error does. Markdown is not formatted.

`pnpm install` installs a [Lefthook](https://lefthook.dev) pre-commit hook (`lefthook.yml`) that runs Biome on the staged files only: it fixes formatting and safe lint issues and re-stages them, and blocks the commit on any lint error or warning left. Skip it with `git commit --no-verify`.

## Run the dev page and dev server

Start each in its own terminal:

```sh
pnpm dev:server  # dev server on http://localhost:3001 (set PORT to change it)
pnpm dev         # dev page on http://localhost:5173
```

The dev page reaches the dev server through the `/api` proxy in `apps/dev/vite.config.ts`. If the dev server runs elsewhere, set `DEV_SERVER_URL` when starting the dev page. Neither needs a build first: both use the core package's TypeScript sources directly. The dev server's endpoints are described in `apps/dev-server/README.md`.

## Placing Items

`createTimeline` takes `placementMilestones`, an ordered list of Milestone names chosen by the data author. Each Item is placed at the first of those Milestones it has. For example, with `["development-start", "first-flight"]` an aircraft is placed at its development start, or at its first flight when it has no development start.

An Item with none of the listed Milestones is not drawn. Nor is an Item whose first listed Milestone has a date that can't be read: there is no fallback to a later Milestone in the list, even one with a readable date. The rest of the Timeline is drawn as usual.

The no-fallback rule follows the spec's wording, "the first one an Item has decides where it sits", although its user stories 8–9 lean the other way ("so that Items without a known development start still appear"). The rule is to be revisited when Milestone dates become structured Historical Dates.

`placementTime(item, placementMilestones)` from `@chronographia/core` applies these rules to one Item. A Data Source that answers windowed requests can use it to choose the Items within a window just as the Timeline places them. The dev server does: see `apps/dev-server/README.md`.

## Publishing

Publish `@chronographia/core` with `pnpm publish`, never `npm publish`. pnpm applies `publishConfig.exports`, which drops the dev-only `source` export; npm would ship it pointing at `src`, which is not in the published package.

## Licence

MIT. See `LICENSE`.
