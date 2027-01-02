/**
 * A Span the Timeline draws: the stretch of time between two of an Item's Milestones, such as
 * its service period, drawn as a bar alongside the Item. `Kind` is the union of the Milestone
 * kinds declared on the Timeline, and a Span names two of them (ADR-0003).
 */
export interface Span<Kind extends string = string> {
  /** The Milestone kind the bar starts at, such as "service-entry". */
  readonly start: Kind;
  /** The Milestone kind the bar ends at, such as "retired". */
  readonly end: Kind;
}
