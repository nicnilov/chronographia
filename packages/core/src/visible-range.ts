/** The stretch of time the Timeline shows, in milliseconds. */
export interface VisibleRange {
  readonly startMs: number;
  readonly durationMs: number;
}

/**
 * The shortest and longest stretch of time a Timeline can be zoomed to, in the calendar Time
 * Model's milliseconds (as JS Date counts them), the only Time Model so far.
 */
export interface ZoomBounds {
  readonly minDurationMs: number;
  readonly maxDurationMs: number;
}

/** Where a point in time sits across the visible range, in percent. */
export function percentAt(range: VisibleRange, timeMs: number): string {
  return `${((timeMs - range.startMs) / range.durationMs) * 100}%`;
}

/** How far a point in time sits before the end of the visible range, in percent. */
export function percentBeforeEnd(range: VisibleRange, timeMs: number): string {
  return `${((range.startMs + range.durationMs - timeMs) / range.durationMs) * 100}%`;
}
