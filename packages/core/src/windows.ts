import type { IntervalMs } from "./interval.ts";
import type { TimeBoundsMs } from "./time-model.ts";
import type { VisibleRange } from "./visible-range.ts";

/**
 * How many windows, at most, the visible range is divided into: a window lasts the shortest
 * power of two milliseconds that is at least this fraction of the visible range. Windows are
 * aligned to multiples of their length from 1970, so a pan asks for a new window only once the
 * visible range reaches one, rather than on every move, and windows at one zoom nest inside
 * those at the next zoom out. See docs/adr/0006-windows-follow-a-power-of-two-grid.md.
 */
const windowsPerVisibleRange = 4;

/** The length of the windows the visible range is loaded in at its duration, in milliseconds. */
function windowLengthMs(durationMs: number): number {
  // At least a millisecond, the finest time a window's bounds can hold as a Date.
  return Math.max(1, 2 ** Math.ceil(Math.log2(durationMs / windowsPerVisibleRange)));
}

/**
 * Keeps track of the stretches of a Thread's time that have been asked for, and works out which
 * windows to ask for next as the visible range moves. It never forgets a stretch, so nothing is
 * asked for twice.
 *
 * A stretch of the visible range not asked for yet, or asked for and not yet answered, is where
 * a Gap will be drawn (#23).
 */
export interface WindowTracker {
  /**
   * The windows to ask for so the visible range is covered, within `timeBounds`: the stretches
   * of the windows the range overlaps that have not been asked for, each stretch whole, in time
   * order. They are taken as asked for.
   */
  windowsToLoad(range: VisibleRange): IntervalMs[];
}

export function createWindowTracker(timeBounds: TimeBoundsMs): WindowTracker {
  /** The stretches asked for, in time order, none overlapping or touching another. */
  let askedFor: IntervalMs[] = [];

  /** Adds a stretch to `askedFor`, merging it with those it overlaps or touches. */
  function markAskedFor(stretch: IntervalMs): void {
    let { startMs, endMs } = stretch;
    const kept: IntervalMs[] = [];
    for (const asked of askedFor) {
      if (asked.endMs < startMs || asked.startMs > endMs) kept.push(asked);
      else {
        startMs = Math.min(startMs, asked.startMs);
        endMs = Math.max(endMs, asked.endMs);
      }
    }
    kept.push({ startMs, endMs });
    askedFor = kept.sort((a, b) => a.startMs - b.startMs);
  }

  /** The parts of `stretch` not yet asked for, in time order. */
  function notAskedFor(stretch: IntervalMs): IntervalMs[] {
    const parts: IntervalMs[] = [];
    let fromMs = stretch.startMs;
    for (const asked of askedFor) {
      if (asked.endMs <= fromMs) continue;
      if (asked.startMs >= stretch.endMs) break;
      if (asked.startMs > fromMs) parts.push({ startMs: fromMs, endMs: asked.startMs });
      fromMs = Math.max(fromMs, asked.endMs);
    }
    if (fromMs < stretch.endMs) parts.push({ startMs: fromMs, endMs: stretch.endMs });
    return parts;
  }

  return {
    windowsToLoad({ startMs, durationMs }) {
      const lengthMs = windowLengthMs(durationMs);
      // The windows the range overlaps, together, kept within the time bounds.
      const covering: IntervalMs = {
        startMs: Math.max(timeBounds.startMs, Math.floor(startMs / lengthMs) * lengthMs),
        endMs: Math.min(timeBounds.endMs, Math.ceil((startMs + durationMs) / lengthMs) * lengthMs),
      };
      const toLoad = notAskedFor(covering);
      for (const stretch of toLoad) markAskedFor(stretch);
      return toLoad;
    },
  };
}
