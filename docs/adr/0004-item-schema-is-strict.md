# The Item schema is strict, and a Root says so

Items gain a `root` flag: `true` for a **Lineage Root**, `false` for an Item that is only a member of another Lineage. The spec first said the flag "defaults to true", which let stored and served data leave it out on Roots. That makes `root` an implicit key: whoever reads an Item has to know the default, and a host key could only be added safely by knowing which predefined keys might be missing. So the Item schema is strict, with no implicit keys:

- Every stored and served Item carries `root`, and a Root has `root: true` written out.
- `root` defaults to `true` only where data is inserted or the Data Source is set up: an Item added without the flag is stored with `root: true`. Past that point nothing reads a missing `root` as true.
- A host may add keys of its own to an Item, and the library carries them through unchanged. Their names must not clash with the predefined keys.

The default stays at insertion so that forgetting the flag makes an Item visible rather than lost, in line with ADR-0003: an Item should never disappear because of its data.

## Considered Options

- **`root` optional and implicitly true in stored and served data.** Rejected: every reader, from the Data Source to the Timeline, would have to apply the same default, and the data alone would no longer say what an Item is.

## Consequences

- `root` is a required key of the library's Item type, and the types reject a host key that shares a name with a predefined one.
- Whatever inserts data, such as the dev server's dataset helper, fills in `root: true`. A Data Source serves the flag as stored and never fills it in per request.
- Any predefined key added later must be written out in stored data too, and may clash with keys hosts already use.
