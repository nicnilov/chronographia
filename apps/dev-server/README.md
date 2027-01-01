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

Answers with a `ThreadWindow` from `@chronographia/core`: `{ "items": Item[] }`, in dataset order.

With no window and no Lineage, every Item is served. A windowed request names the window and the Timeline's Placement Milestone list:

```sh
curl "http://localhost:3001/items?from=1940-01-01&to=1945-01-01&placement=development-start&placement=first-flight"
```

| Parameter | Meaning |
| --- | --- |
| `from` | Start of the window, a date such as `1940-01-01`. Included. |
| `to` | End of the window, a date such as `1945-01-01`. Excluded. |
| `placement` | A Placement Milestone name. Repeat it once per name, in the Timeline's order of preference. At least one is required. |

The response holds exactly the Items whose Placement Milestone falls within the window, from `from` up to but excluding `to`. There is no margin. Because the end is excluded, windows that meet end to start never return the same Item twice. A window whose `to` equals its `from` is empty.

`from` and `to` are read with `Date.parse`. A calendar date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`), such as `1940-01-01`, is the start of that day UTC, which is where the Timeline's calendar Time Model places a Milestone with that date, so a window and the Items in it agree. `Date.parse` also reads other forms, such as a date-time with no offset, which it takes as local time; use plain dates, as the sample dataset does.

A request with only one of `from` and `to`, a date that can't be read, a `to` before `from`, or no `placement` gets `400` with `{ "error": "..." }`.

#### The Placement Milestone list comes with each request

The Placement Milestone list is configured on the Timeline (`placementMilestones` in `createTimeline`), so the request carries it rather than the server holding a copy. That way the server and the Timeline can't drift apart, and two Timelines with different lists can use the same server.

Each Item is placed by `placementTime` from `@chronographia/core`, the same function the Timeline places Items with. An Item is placed at the first Milestone it has from the list. An Item with none of them, or whose first listed Milestone has a date the calendar Time Model can't read (anything but `YYYY`, `YYYY-MM` or `YYYY-MM-DD`), is in no window. There is no fallback to a later name in the list.

### Lineage queries: `GET /items?lineage=...`

A request naming a Lineage Root answers with that Root's Lineage instead of every Item, and names the Timeline's Lineage Relation kinds:

```sh
curl "http://localhost:3001/items?lineage=spitfire&lineageRelation=variant-of"
curl "http://localhost:3001/items?lineage=spitfire&lineageRelation=variant-of&from=1942-01-01&to=1945-01-01&placement=first-flight"
```

| Parameter | Meaning |
| --- | --- |
| `lineage` | The id of the Lineage Root. |
| `lineageRelation` | A Relation kind that defines Lineages, such as `variant-of`. Repeat it once per kind. At least one is required. |

A window (`from`, `to`, `placement`) works as above. It narrows the Lineage's members, but the Root is always served, wherever it is placed. Items are served in dataset order.

The Lineage is the Root and every Item reachable from it along Relations of the named kinds. A Relation `from` A `to` B means A is a member of B's Lineage (A is a variant of B), so the traversal goes from each Relation's `to` end to its `from` end. Lineage Relation kinds are treated as directed, whatever direction the dataset declares for them. When it reaches another Lineage Root, such as the Seafire from the Spitfire, that Root is included but the traversal doesn't continue past it, so the Seafire's own variants are not in the Spitfire's Lineage. Lineages are a graph: an Item reached along several paths is served once, an Item can be in several Lineages, and cycles are harmless.

Like the Placement Milestone list, the Lineage Relation kinds are configured on the Timeline, so each request carries them.

A Lineage request with no `lineageRelation`, or whose `lineage` is an Item that is not a Lineage Root, gets `400`. An unknown `lineage` gets `404`.

#### Lineages in the dataset

An Item is a Lineage Root unless it has `root: false`. Relations live in `sampleRelations` in `src/sample-dataset.ts`. They define Lineages but aren't served yet. The dataset has these Lineages along `variant-of`:

- The Spitfire: the Mk IX, Mk XIV and F Mk 24, and the Seafire, which is a Root.
- The Seafire: the Seafire F Mk XV and F Mk 47.
- The MiG-21: the MiG-21bis. The F-4: the F-4E.

The Tu-104 is `derived-from` the Tu-16, so it doesn't join a Lineage along `variant-of` alone.

## Latency

`LATENCY_MS` sets artificial latency for every response, in milliseconds. A request's `latency` query parameter overrides it for that request, such as `/items?latency=800`. An invalid `LATENCY_MS` stops the server at startup.

## Tests

`pnpm test` runs light HTTP tests against a server on a free port (`test/server.test.ts`) and checks startup (`test/main.test.ts`).
