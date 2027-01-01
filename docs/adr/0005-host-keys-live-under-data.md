# Host keys live under `data`

A host may carry keys of its own on an Item. At first these sat beside the library's keys, under the rule that their names must not clash with the predefined ones. That rule only covers the keys the library has today: a predefined key added in a later release could take a name a host already uses, and break that host on upgrade. So a host's keys go under a single `data` property, which the host owns and types and the library carries through unchanged without reading. Every other top-level name on an Item is reserved for the library.

## Considered Options

- **Host keys beside the library's, with names that must not clash.** This was the first rule (ADR-0004). Rejected: every new predefined key would be a breaking change for any host already using that name.
- **Prefix the library's keys with an underscore, such as `_root`.** Rejected: hosts use underscores too (MongoDB's `_id`), so this only moves the clash to a smaller set of names.
- **Namespace the library's keys, such as `core:root`.** Rejected: such names need quoting wherever they are read, as in `item["core:root"]`, in the library, its tests and every host.

## Consequences

- Adding a predefined key is never a breaking change for a host's keys.
- The library's Item type is generic over the host's `data` type. So are the Data Source, the Card renderer and the Timeline's options, which infer it from the Data Source.
- An Item's `id` is opaque to the library, which only compares ids for equality. Anything readable a host wants in its URLs, such as the dev page's slugs, is a host key under `data`, turned into an id by the host before it asks its Data Source for anything.
