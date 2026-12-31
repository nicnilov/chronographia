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

With no window, every Item is served. A windowed request names the window and the Timeline's Placement Milestone list:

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

## Latency

`LATENCY_MS` sets artificial latency for every response, in milliseconds. A request's `latency` query parameter overrides it for that request, such as `/items?latency=800`. An invalid `LATENCY_MS` stops the server at startup.

## Tests

`pnpm test` runs light HTTP tests against a server on a free port (`test/server.test.ts`) and checks startup (`test/main.test.ts`).
