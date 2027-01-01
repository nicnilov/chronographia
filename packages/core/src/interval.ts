/**
 * A stretch of time from its start to its end, in milliseconds since 1970-01-01 UTC. It says
 * nothing about what the stretch is: a drawn Item's box, a window asked for, and so on. A
 * Timeline's time bounds have their own type, `TimeBoundsMs`.
 */
export interface IntervalMs {
  readonly startMs: number;
  readonly endMs: number;
}
