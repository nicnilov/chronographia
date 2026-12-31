import type { TimeModel } from "./time-model.js";
import { percentAt, type VisibleRange } from "./visible-range.js";

export interface Axis {
  readonly element: HTMLElement;
  /** Draws the Time Model's ticks across the visible range. */
  render(range: VisibleRange): void;
}

export function createAxis(timeModel: TimeModel): Axis {
  const element = document.createElement("div");
  element.className = "chronographia-axis";
  element.style.position = "relative";
  return {
    element,
    render(range) {
      element.replaceChildren(
        ...timeModel
          .ticksWithin(range.startMs, range.startMs + range.durationMs)
          .map(({ timeMs, label }) => {
            const tick = document.createElement("div");
            tick.className = "chronographia-axis-tick";
            tick.style.position = "absolute";
            tick.style.left = percentAt(range, timeMs);
            tick.textContent = label;
            return tick;
          }),
      );
    },
  };
}
