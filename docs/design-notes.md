# Design notes

The user's directions, constraints and open questions that are not settled yet. This file is loaded into every session through AGENTS.md. Each entry names what will resolve it. Once it is resolved into an ADR, a spec change or a ticket that carries it, delete the entry; git keeps the history.

## Clusters come from the Data Source too

_2027-01-01, the user, after #8 ([original note](https://github.com/nicnilov/chronographia/issues/14#issuecomment-8279206835
https://github.com/nicnilov/chronographia/issues/14#issuecomment-8293415259))._

"Clustering should also happen at the Data Source. When the zoom covers a wide range of dates, it should return Clusters, not the whole database." The library still clusters on its own whenever it holds more Items than fit at the current zoom.

- **Conflicts with:** spec #1 › Clusters ("computed in the browser … from the loaded Items") and #1 › Out of Scope ("Clusters supplied by the server").
- **Affects:** #14 Clusters, the window loading from #20 (ADR-0006), #21, #22, #23 and #88.
- **Resolved by:** #89, which finds a strategy for zoom-driven loading and records it as a spec change and an ADR.

## The Data Source contract must suit the host's store

_2027-01-02, the user, discussing #89._

Each host picks its own data store, and the store decides how hard the host's side of the Data Source is to build, clustering included. The aviation history website is the host that motivates the library, so its backend is the main case to design for.

- **Working assumption for #89:** the host's store has SQL capabilities, with no custom indexing code and no separate data-preparation step. Each candidate loading and clustering contract is judged by how simply SQL can answer it. The store answers each request as it comes, so the contract doesn't have to map requests to files prepared ahead of time, and Clusters from the Data Source reduce to counts per time bucket (`GROUP BY`).
- **Open, the aviation host's store:** #1 leaves that website and its production backend out of scope, but it is the main case #89 designs for. The user leans towards Postgres, because the data is updated over time. A single-file SQL store such as SQLite is also an option, on a server or served as is and queried in the browser through WebAssembly. Serving it to the browser makes reads static but doesn't answer how the data gets updated, so the choice isn't made yet. #89 doesn't depend on it.
- **Size:** about a few thousand Items for now (the user's estimate).
- **Dev server:** it keeps its in-memory dataset unless a prototype needs a real store.
- **Resolved by:** #89.

## A Span in view loads its Item

_2027-01-02, the user, reviewing #12 ([PR #96](https://github.com/nicnilov/chronographia/pull/96))._

"Items should be loaded in such a way that if the bar falls into view, it should be loaded, regardless of whether the item itself is visible." Today a window holds the Items whose Placement Milestone falls inside it (ADR-0006), so an aircraft placed in 1935 and retired in 1961 has no bar when the view is 1950–1960.

- **Conflicts with:** ADR-0006, which selects a window's Items by Placement Milestone only.
- **Affects:** the window loading from #20, the Data Source contract, #12's Spans, and Clusters from the Data Source (an Item whose Span crosses a bucket may belong to it too).
- **Resolved by:** #89, which settles zoom-driven loading, or a follow-up ticket if #89 leaves it out.
