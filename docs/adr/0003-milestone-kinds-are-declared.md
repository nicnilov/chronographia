# Milestone kinds are declared, and every Item has at least one Milestone

Until now the Timeline was configured with an ordered list of Placement Milestone names, and an Item with none of them was silently left off the Timeline. In the sample dataset this hid the MiG-21bis, whose only Milestone is service-entry. An Item should never disappear because of its data. So Milestone kinds are now a declared, closed set, related to Items the way a foreign key relates rows to a table:

- The Timeline configuration declares every Milestone kind in one ordered list, and the order is the placement priority.
- An Item may only use declared kinds, and must have at least one Milestone.

A valid Item therefore always has a Placement Milestone.

The rule is checked when data is inserted, and never when it is served. Whatever stores the data assumes it is valid: checking it at startup or on every request would soon cost too much. The library states the rule in its types. The dev server's dataset is checked by the typecheck when it is written, and the server serves it without validating it. The Timeline does no runtime validation either.

## Considered Options

- **Fall back to the earliest of the Item's other Milestones** when it has none of the configured ones. Rejected: undeclared kinds would get an arbitrary priority, and a misspelt kind would go unnoticed.
- **Fall back to the order the data lists Milestones in.** Rejected: it depends on key order in the data.
- **Validate the data where it is served**, at dev-server startup or per request. Rejected: the cost grows with the data, and the check belongs where the data comes in.
- **Draw an Item with no usable Milestone at a visibly wrong place**, so it gets noticed and fixed. This would still be better than hiding it. Not needed while data is checked on insert, but the Timeline must still not crash on such an Item.

## Consequences

- A data author can no longer add a Milestone kind without declaring it on the Timeline.
- Span definitions name declared kinds.
