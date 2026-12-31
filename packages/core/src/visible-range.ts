/** The stretch of time the Timeline shows, in milliseconds. */
export interface VisibleRange {
  readonly startMs: number;
  readonly durationMs: number;
}

/** Where a point in time sits across the visible range, in percent. */
export function percentAt(range: VisibleRange, timeMs: number): string {
  return `${((timeMs - range.startMs) / range.durationMs) * 100}%`;
}
