import type { TimeRange } from "./data-source.js";
import { percentAt, type VisibleRange } from "./visible-range.js";

/** The time at which a calendar year begins (UTC), in milliseconds. */
function startOfYear(year: number): number {
  const date = new Date(0);
  // setUTCFullYear, unlike Date.UTC, does not map years 0–99 onto 1900–1999.
  date.setUTCFullYear(year, 0, 1);
  return date.getTime();
}

/** The years whose first moment falls within the range, in order. */
function yearsWithin(range: TimeRange): number[] {
  const years: number[] = [];
  let year = range.start.getUTCFullYear();
  if (startOfYear(year) < range.start.getTime()) year += 1;
  for (; startOfYear(year) <= range.end.getTime(); year += 1) years.push(year);
  return years;
}

export interface Axis {
  readonly element: HTMLElement;
  /** Labels every year that begins within the visible range. */
  render(range: VisibleRange): void;
}

export function createAxis(): Axis {
  const element = document.createElement("div");
  element.className = "chronographia-axis";
  element.style.position = "relative";
  return {
    element,
    render(range) {
      const shown = {
        start: new Date(range.startMs),
        end: new Date(range.startMs + range.durationMs),
      };
      element.replaceChildren(
        ...yearsWithin(shown).map((year) => {
          const tick = document.createElement("div");
          tick.className = "chronographia-axis-tick";
          tick.style.position = "absolute";
          tick.style.left = percentAt(range, startOfYear(year));
          tick.textContent = String(year);
          return tick;
        }),
      );
    },
  };
}
