# Data Source members are added as required, not optional

The Data Source contract grows ticket by ticket: Relations and Sections in window responses, the Filter in requests, and `loadItemDetails` for Cards. Each new member is added as required, even though an optional member would leave existing hosts compiling. Nothing has been published, so no host implementation can break, and an optional member would weaken the contract: "every window response includes the Section list" can't be relied on if the list may be missing.

## Consequences

- Every ticket that adds a member updates every Data Source in the repo in the same change: the dev page's HTTP adapter and the tests' scripted fake.
- Once `@chronographia/core` is published, adding a required member is a breaking change. Revisit this decision before the first release.
