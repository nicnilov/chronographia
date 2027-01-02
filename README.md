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

Inside a herdr pane, `pnpm dev:panes` does both: it splits the current pane to the right, then splits the new pane down, and runs `pnpm dev:server` in the top one and `pnpm dev` in the bottom one, both in the worktree root. Outside herdr it exits with an error.

The dev page reaches the dev server through the `/api` proxy in `apps/dev/vite.config.ts`. If the dev server runs elsewhere, set `DEV_SERVER_URL` when starting the dev page. Neither needs a build first: both use the core package's TypeScript sources directly. The dev server's endpoints are described in `apps/dev-server/README.md`.

## Items and host keys

An Item's `id` is opaque: the library never parses it, orders by it or derives meaning from it, and only compares ids for equality. Store UUIDs, or anything else that is a string; a host whose keys are numbers turns them into strings.

Every top-level key on an Item belongs to the library. A host's own keys go under the Item's optional `data` property, which the library carries through unchanged and never reads, so a key the library adds later can never clash with a host's (ADR-0005). `Item`, `DataSource` and `CardRenderer` take the host's `data` type as their second type parameter, and `createTimeline` infers it from the Data Source, so a Card renderer reads `item.data` with the host's own type. In an Item written as an object literal, a host key put beside the library's keys fails to type-check (TypeScript's excess-property check). The dev page's Items carry a readable slug this way, under `data`.

## Placing Items

`createTimeline` takes `milestoneKinds`: every Milestone kind an Item may have, chosen by the data author, in placement priority order. Each Item is placed at its Placement Milestone, the first of those kinds it has. For example, with `["development-start", "first-flight", "service-entry"]` an aircraft is placed at its development start, at its first flight when it has no development start, and at its service entry when it has neither.

Milestone kinds are a closed set (ADR-0003). Every Item has at least one Milestone, and each is of a declared kind. So every valid Item has a Placement Milestone.

The types state the rule. `Item`, `Milestones` and `DataSource` take the union of declared kinds. `createTimeline` infers that union from `milestoneKinds`. An Item with no Milestone, or with an undeclared kind, fails to type-check. So does a `DataSource<string>` passed with a literal `milestoneKinds`, because it does not promise declared kinds: type the Data Source against them instead, as the dev page does.

Data is checked where it is inserted. The Timeline does no checking of its own. An Item that breaks the rule all the same is not drawn. The rest of the Timeline is drawn as usual.

Nor is an Item drawn whose Placement Milestone has a date that can't be read: there is no fallback to a later kind, even one with a readable date. This rule is to be revisited when Milestone dates become structured Historical Dates.

`placementTime(item, milestoneKinds)` from `@chronographia/core` applies these rules to one Item. A Data Source that answers windowed requests can use it to choose the Items within a window just as the Timeline places them. The dev server does: see `apps/dev-server/README.md`.

## Stacking Items

Items whose boxes would overlap across are stacked in Tiers, so none hides another. The Timeline measures each Item's box as drawn, with `getBoundingClientRect`, and works out how long a stretch of time it covers at the current zoom. Taking the Items in time order, it puts each in the first Tier, from the top, where its box overlaps no other, and sets its `top` so each Tier sits below the one above, as tall as its tallest box. Relations play no part. Tiers do not read in time order from the top: an Item goes in the first Tier with room for it, so an earlier Item can end up in a lower Tier than later ones.

Stacking is worked out again when a zoom or a resize changes the scale, but not when the Timeline pans, so panning never moves an Item to another Tier. Give Items a fixed width, as the dev page does: an Item that sizes to its content can shrink near the Timeline's right edge. To keep a gap between Items, use padding or a transparent border, which count in the box, rather than a margin, which does not.

A Thread grows to hold its Tiers: each time the Items are stacked, the Timeline sets the Thread's `height` to the Tiers' total height. Host CSS can still give `.chronographia-thread` a `min-height`.

The Timeline keeps the height of the element it mounts into: it sets `height: 100%` on `.chronographia-timeline`, so give the container a height, as the dev page does. When the Threads are taller than that, the Timeline scrolls vertically, with the axis pinned at the top; a single Thread never scrolls on its own. Give the axis a background, or Items scrolled beneath it show through. The wheel still zooms, so the viewer scrolls by dragging: the horizontal part of a drag pans time, and the vertical part scrolls the Threads. The scrollbar works too, though on systems that hide scrollbars until the content scrolls, it shows only if the host styles it, as the dev page does with `::-webkit-scrollbar`. A container with no set height lets the Timeline grow to its Threads, with no scrolling.

An open Card is placed in the scrolled content, so it scrolls along with its Item.

## Drawing Relations

Each window a Data Source answers with carries `relations`: the Relations that touch its Items, each a `from` and a `to` Item id and a `kind`, such as `variant-of`. The Timeline keeps every Relation it is sent, once by `from`, `to` and `kind`, and draws each whose two ends are both drawn, whichever windows they came in. A Relation whose other end isn't drawn yet is not drawn.

Each Relation is drawn as an elbow connector, across, then up or down, then across, in one SVG layer above the Items. It leaves the right edge of the earlier box, halfway down it, and reaches the left edge of the later one, turning halfway between them. Which way the Relation points plays no part in its shape. When the two boxes overlap across, as Items in different Tiers can, it joins their left edges instead, turning just left of both. Connectors follow their Items as the Timeline pans, zooms and restacks, and may overlap one another. Relations never affect where Items are placed. The layer lets clicks through to the Items beneath it.

`relationCornerRadiusPx` in `createTimeline` rounds the corners; left out, they are square. Style connectors with CSS:

| Selector | Element |
| --- | --- |
| `svg.chronographia-relations` | The layer |
| `path.chronographia-relation` | A connector; the Timeline sets `fill="none"` and `stroke="currentColor"` |
| `.chronographia-relation-<kind>`, such as `.chronographia-relation-variant-of` | A connector of that kind, when the kind has no whitespace |

Each connector also carries its Relation as `data-relation-from`, `data-relation-to` and `data-relation-kind`.

## Styling the axis

The axis marks time in two rows: minor ticks at every step (days, months, years...) and major ticks naming the larger unit they fall in (the month above a row of days, the year above a row of months). `@chronographia/core` ships no stylesheet. It sets only what positioning needs, `position: sticky` at the top on the axis, so it stays in view while the Threads scroll vertically, and `position: absolute` with a `left` on each tick, and leaves everything else to the host page. Without host CSS the two rows sit on top of each other and their labels overlap, so give the axis a height and a background, and put one row at the top and the other at the bottom:

| Class | Element |
| --- | --- |
| `chronographia-axis` | The axis |
| `chronographia-axis-row`, with `chronographia-axis-row-minor` or `chronographia-axis-row-major` | A row of ticks |
| `chronographia-axis-tick`, with `chronographia-axis-tick-minor` or `chronographia-axis-tick-major` | A tick |
| `chronographia-axis-label` | The label inside a tick |

```css
.chronographia-axis { height: 2.6rem; font-size: 0.7rem; background: #fff; }
.chronographia-axis-tick { white-space: nowrap; padding-left: 2px; }
.chronographia-axis-tick-minor { bottom: 0; height: 1.2rem; border-left: 1px solid #bbb; }
.chronographia-axis-tick-major { top: 0; height: 1.4rem; border-left: 1px solid #555; font-weight: 600; }
```

The dev page's `apps/dev/index.html` has a fuller example.

Known limit: the axis does not measure labels. It estimates a label's width from its character count, at 0.6 em a character plus a 1 em gap, in the axis's computed font size. That fits digits and short month names in common fonts, but in a noticeably wider font, or with wider letter spacing, neighbouring labels can still touch.

## Publishing

Publish `@chronographia/core` with `pnpm publish`, never `npm publish`. pnpm applies `publishConfig.exports`, which drops the dev-only `source` export; npm would ship it pointing at `src`, which is not in the published package.

## Licence

MIT. See `LICENSE`.
