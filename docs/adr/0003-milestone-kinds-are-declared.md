# Milestone kinds are declared, and every Item has at least one Milestone

Until now the Timeline was configured with an ordered list of Placement Milestone names, and an Item with none of them was silently left off the Timeline. In the sample dataset this hid the MiG-21bis, whose only Milestone is service-entry. An Item should never disappear because of its data. So Milestone kinds are now a declared, closed set, related to Items the way a foreign key relates rows to a table:

- The Timeline configuration declares every Milestone kind in one ordered list, and the order is the placement priority.
- An Item may only use declared kinds, and must have at least one Milestone.

A valid Item therefore always has a Placement Milestone. The rule is enforced where the data is made, through core's types and the dev server's dataset check, not by runtime validation in the Timeline.

## Considered Options

- **Fall back to the earliest of the Item's other Milestones** when it has none of the configured ones. Rejected: undeclared kinds would get an arbitrary priority, and a misspelt kind would go unnoticed.
- **Fall back to the order the data lists Milestones in.** Rejected: it depends on key order in the data.
- **Draw an Item with no usable Milestone at a visibly wrong place**, so it gets noticed and fixed. This would still be better than hiding it. Not needed once the types and the data check rule such Items out, but the Timeline must still not crash on one.

## Consequences

- A data author can no longer add a Milestone kind without declaring it on the Timeline.
- Span definitions name declared kinds.
