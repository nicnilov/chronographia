import type { TimeBoundsMs } from "./time-model.ts";

/** The stretch of time the Timeline shows, in milliseconds. */
export interface VisibleRange {
  readonly startMs: number;
  readonly durationMs: number;
}

/**
 * `range` moved as little as it takes for it to start and end within `bounds`, which must be
 * at least as long as it.
 */
export function keepWithin(range: VisibleRange, bounds: TimeBoundsMs): VisibleRange {
  const startMs = Math.min(
    Math.max(range.startMs, bounds.startMs),
    bounds.endMs - range.durationMs,
  );
  return startMs === range.startMs ? range : { ...range, startMs };
}

/**
 * The shortest and longest stretch of time a Timeline can be zoomed to, in the calendar Time
 * Model's milliseconds (as JS Date counts them), the only Time Model so far.
 */
export interface ZoomBounds {
  readonly minDurationMs: number;
  readonly maxDurationMs: number;
}

/** A fraction of the visible range's width as a CSS percentage. */
export function percentOf(fraction: number): string {
  // Fixed-point, because a tiny fraction such as 5e-10 would otherwise print in exponent form,
  // which not every CSS parser accepts.
  return `${(fraction * 100).toFixed(10)}%`;
}

/** Where a point in time sits across the visible range, as a fraction of its width. */
export function fractionAt(range: VisibleRange, timeMs: number): number {
  return (timeMs - range.startMs) / range.durationMs;
}

/** Where a point in time sits across the visible range, in percent. */
export function percentAt(range: VisibleRange, timeMs: number): string {
  return percentOf(fractionAt(range, timeMs));
}

/** How far a point in time sits before the end of the visible range, in percent. */
export function percentBeforeEnd(range: VisibleRange, timeMs: number): string {
  return percentOf((range.startMs + range.durationMs - timeMs) / range.durationMs);
}
