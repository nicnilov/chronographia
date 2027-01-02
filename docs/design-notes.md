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

Each host picks its own data store: an SQL database, a NoSQL store, or JSON files with custom code. The store decides how hard the host's side of the Data Source is to build, clustering included. The aviation history website is the host that motivates the library, so its backend is the main case to design for. Any other host should still be able to build the contract with little effort.

- **Constraints on #89:** judge each candidate loading and clustering contract first against the aviation host's backend, then against SQL, a document store and flat files in general.
- **Open, the aviation host's store:** #1 leaves that website and its production backend out of scope, but its store is an input to #89. The user leans towards Postgres, because the data is updated over time. The alternative they're weighing: Postgres only for preparing the data, exporting JSON bundles that the site serves as static files, which makes deployment much simpler. Either database could instead be a single-file SQL store such as SQLite. If it's bundles, the contract must map every request to a finite set of files prepared ahead of time, and Filters are the hard part. #89 designs for the static case, which keeps the live database case possible.
- **SQLite in the browser:** the user points out that the site could serve its SQLite file as is and query it in the browser through WebAssembly. With about a few thousand Items for now (the user's estimate), the whole file loads at once. That gives a static deployment that still answers any window, zoom and Filter. If the aviation site goes this way, its performance doesn't depend on #89. #89 then decides what the library offers larger hosts, and whether it can wait.
- **Dev server:** it keeps its in-memory dataset unless a prototype needs a real store.
- **Resolved by:** #89.
