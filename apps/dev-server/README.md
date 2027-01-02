# Dev server

A TypeScript HTTP server that serves the sample aviation dataset (`src/sample-dataset.ts`) to the dev page. It is for development only. Node runs it, and the core package's sources it imports, directly through type stripping, with no build.

```sh
pnpm dev:server                    # http://localhost:3001; set PORT to change it
LATENCY_MS=800 pnpm dev:server     # add 800 ms of latency to every response
```

## Endpoints

### `GET /health`

Answers `{ "status": "ok" }`.

### `GET /items`

Answers with a `ThreadWindow` from `@chronographia/core`: `{ "items": Item[], "sections": Section[] }`, with the Items in dataset order. Every Item is served as stored, with its `root` flag written out (see [Lineages in the dataset](#lineages-in-the-dataset)) and its slug under `data` (see [Ids and slugs](#ids-and-slugs)).

A request that names no Lineage is for the Main View, so it is answered with the Lineage Roots only: the Items with `root: true`. With no window either, every Lineage Root is served. A windowed request names the window and the Timeline's declared Milestone kinds:

```sh
curl "http://localhost:3001/items?from=1940-01-01&to=1945-01-01&milestoneKind=development-start&milestoneKind=first-flight&milestoneKind=service-entry&milestoneKind=retired"
```

| Parameter | Meaning |
| --- | --- |
| `from` | Start of the window, a date such as `1940-01-01`. Included. |
| `to` | End of the window, a date such as `1945-01-01`. Excluded. |
| `milestoneKind` | A Milestone kind declared on the Timeline. Repeat it once per kind, in the Timeline's placement priority order. At least one is required. |

The response holds exactly the Lineage Roots whose Placement Milestone falls within the window, from `from` up to but excluding `to`. There is no margin. Because the end is excluded, windows that meet end to start never return the same Item twice. A window whose `to` equals its `from` is empty.

`from` and `to` are read with `Date.parse`. A calendar date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`), such as `1940-01-01`, is the start of that day UTC, which is where the Timeline's calendar Time Model places a Milestone with that date, so a window and the Items in it agree. `Date.parse` also reads other forms, such as a date-time with no offset, which it takes as local time; use plain dates, as the sample dataset does, or a UTC date-time such as `1940-01-01T00:00:00.000Z`, which is what the dev page's HTTP adapter sends (`Date.prototype.toISOString`).

A request with only one of `from` and `to`, a date that can't be read, a `to` before `from`, or no `milestoneKind` gets `400` with `{ "error": "..." }`.

#### The Milestone kinds come with each request

The Milestone kinds and their placement priority are declared on the Timeline (`milestoneKinds` in `createTimeline`), so the request carries them rather than the server holding a copy. That way the server and the Timeline can't drift apart, and two Timelines with different priorities can use the same server.

Each Item is placed by `placementTime` from `@chronographia/core`, the same function the Timeline places Items with. An Item is placed at its Placement Milestone, the first Milestone it has in the order of the kinds. An Item whose Placement Milestone has a date the calendar Time Model can't read (anything but `YYYY`, `YYYY-MM` or `YYYY-MM-DD`) is in no window. There is no fallback to a later kind. An Item with no Milestone of a listed kind is in no window either. When every kind is listed, the sample dataset has no such Item.

The same rules place the members of a Lineage in a Lineage request's window.

### Lineage queries: `GET /items?lineage=...`

A request naming a Lineage Root answers with that Root's Lineage instead of the Main View, and names the Timeline's Lineage Relation kinds:

```sh
# The Spitfire's id, as /items/by-slug/spitfire answers it.
SPITFIRE=01a2d645-5e00-7aae-aa95-c128c0344e41
curl "http://localhost:3001/items?lineage=$SPITFIRE&lineageRelation=variant-of"
curl "http://localhost:3001/items?lineage=$SPITFIRE&lineageRelation=variant-of&from=1942-01-01&to=1945-01-01&milestoneKind=first-flight"
```

| Parameter | Meaning |
| --- | --- |
| `lineage` | The id of the Lineage Root, never its slug. |
| `lineageRelation` | A Relation kind that defines Lineages, such as `variant-of`. Repeat it once per kind. At least one is required. |

A window (`from`, `to`, `milestoneKind`) works as above. It narrows the Lineage's members, but the Root is always served, wherever it is placed. Items are served in dataset order.

The Lineage is the Root and every Item reachable from it along Relations of the named kinds. A Relation `from` A `to` B means A is a member of B's Lineage (A is a variant of B), so the traversal goes from each Relation's `to` end to its `from` end. Lineage Relation kinds are treated as directed, whatever direction the dataset declares for them. When it reaches another Lineage Root, such as the Seafire from the Spitfire, that Root is included but the traversal doesn't continue past it, so the Seafire's own variants are not in the Spitfire's Lineage. Lineages are a graph: an Item reached along several paths is served once, an Item can be in several Lineages, and cycles are harmless.

Like the Milestone kinds, the Lineage Relation kinds are configured on the Timeline, so each request carries them.

A Lineage request with no `lineageRelation`, or whose `lineage` is an Item that is not a Lineage Root, gets `400`. An unknown `lineage` gets `404`, and so does a slug, such as `lineage=spitfire`: the server looks Lineage Roots up by id only.

### Sections: `GET /items?groupBy=...`

A request naming a Tag key in `groupBy`, such as `groupBy=manufacturer`, gets the Thread's complete Section list in `sections`: one `{ "value": ... }` per value the key has among all the Thread's Items (the Lineage Roots for the Main View, the Lineage's Items for a Lineage request), whatever the window. So every windowed response repeats the same list, and a Section is listed even where the window has none of its Items. Sections are in alphabetical order, which is the order the Timeline shows them in. Without `groupBy`, `sections` is empty.

```sh
curl "http://localhost:3001/items?groupBy=manufacturer&from=1940-01-01&to=1945-01-01&milestoneKind=first-flight"
```

Each sample Item carries a manufacturer and a role Tag, such as `{ "manufacturer": ["Supermarine"], "role": ["military"] }`. They are written in `sampleTagsBySlug` in `src/sample-dataset.ts`, by slug, and `insertItem` writes `tags` out on every Item, as `{}` on one with none (ADR-0004). Concorde has two manufacturers.

### `GET /items/by-slug/<slug>`

Answers with the Item whose slug is `<slug>`, as stored, such as `/items/by-slug/mig-21` for the MiG-21. An unknown slug gets `404` with `{ "error": "..." }`. It is not part of the Data Source: the dev page uses it to turn a slug in its own URL, such as `?lineage=mig-21`, into the Item's id before it asks for anything, so every Data Source request carries ids.

#### Lineages in the dataset

Every Item carries `root`: `true` for a Lineage Root, `false` for an Item that is only a member of another Lineage. The Item schema is strict (ADR-0004), so the flag is stored and served on Roots too. An Item to insert in `src/sample-dataset.ts` may leave it out for a Root: `insertItem`, which inserts each one into the dataset, writes it out as `root: true`. That is the only place it defaults. The server serves Items as stored and never fills `root` in per request, so an Item in a given `dataset` without `root` is not a Lineage Root.

Relations live in `sampleRelations` in `src/sample-dataset.ts`. They define Lineages but aren't served yet. Each refers to its Items by id. They are written by slug, for readability, and `insertRelation` turns each slug into the Item's id as the Relation is inserted; an unknown slug stops the server at startup. The dataset has these Lineages along `variant-of`:

- The Spitfire: the Mk IX, Mk XIV and F Mk 24, and the Seafire, which is a Root.
- The Seafire: the Seafire F Mk XV and F Mk 47.
- The MiG-21: the MiG-21F-13, MiG-21PF, MiG-21MF and MiG-21bis, so the Main View shows the MiG-21 once and none of its versions.
- The F-4: the F-4E.

The Tu-104 is `derived-from` the Tu-16, so it doesn't join a Lineage along `variant-of` alone.

## Ids and slugs

Each sample Item's `id` is a UUID (UUIDv7), opaque like a real backend's, which the library only compares for equality. Each Item also carries a readable slug, such as `mig-21`, as a host key under `data` (ADR-0005): `{ "id": "01a2d645-5e0c-...", "data": { "slug": "mig-21" }, ... }`. Slugs are unique within the dataset, and every sample Item to insert must have one. Only the dev page reads them, to keep its URLs readable; the library knows nothing of slugs.

## The dataset is checked when it is written

The sample dataset declares its Milestone kinds as `sampleMilestoneKinds` in `src/sample-dataset.ts`. Every sample Item to insert is typed against them, so `pnpm typecheck` checks the dataset. The server serves it unchecked (ADR-0003). To add a Milestone kind, declare it there and on the dev page's Timeline. `pnpm typecheck` fails until the two lists hold the same kinds.

## Request log

The server prints a line for each request it answers: its method, its URL with the query decoded, and the status, such as

```
GET /items?from=1917-09-27T06:09:18.336Z&to=1987-06-03T21:56:53.888Z&milestoneKind=development-start&milestoneKind=first-flight&milestoneKind=service-entry&milestoneKind=retired -> 200
```

The dev page's Timeline loads window by window as the viewer pans and zooms, so the log shows each window it asks for. `createDevServer` takes the logger as its `log` option and logs nothing without one.

## Latency

`LATENCY_MS` sets artificial latency for every response, in milliseconds. A request's `latency` query parameter overrides it for that request, such as `/items?latency=800`. An invalid `LATENCY_MS` stops the server at startup.

## Tests

`pnpm test` runs light HTTP tests against a server on a free port (`test/server.test.ts`) and checks startup (`test/main.test.ts`).
