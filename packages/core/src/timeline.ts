import type { DataSource, TimeRange } from "./data-source.js";
import type { Item } from "./item.js";

export interface TimelineOptions {
  /** The element the Timeline mounts into. */
  readonly container: HTMLElement;
  /** Answers the Timeline's requests for Items. */
  readonly dataSource: DataSource;
  /**
   * Milestone names in order of preference. An Item is placed at the first of these
   * Milestones it has; an Item with none of them is not drawn.
   */
  readonly placementMilestones: readonly string[];
  /** The stretch of time shown. Fixed for now. */
  readonly visibleRange: TimeRange;
}

export interface Timeline {
  /** Removes the Timeline from its container. */
  destroy(): void;
}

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

/** The default Item renderer: the Item's image and title. */
function defaultItemContent(item: Item): Node[] {
  const image = document.createElement("img");
  image.className = "chronographia-item-image";
  image.src = item.imageUrl;
  // The title is shown alongside, so the image is decorative.
  image.alt = "";

  const title = document.createElement("span");
  title.className = "chronographia-item-title";
  title.textContent = item.title;

  return [image, title];
}

export function createTimeline(options: TimelineOptions): Timeline {
  const { dataSource, placementMilestones, visibleRange } = options;
  const startMs = visibleRange.start.getTime();
  const endMs = visibleRange.end.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    throw new RangeError("createTimeline: visibleRange start and end must be valid dates");
  }
  const durationMs = endMs - startMs;
  if (durationMs <= 0) {
    throw new RangeError("createTimeline: visibleRange must start before it ends");
  }

  /** Where a point in time sits across the visible range, in percent. */
  function percentAt(timeMs: number): string {
    return `${((timeMs - startMs) / durationMs) * 100}%`;
  }

  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  options.container.append(root);

  const axis = document.createElement("div");
  axis.className = "chronographia-axis";
  axis.style.position = "relative";
  for (const year of yearsWithin(visibleRange)) {
    const tick = document.createElement("div");
    tick.className = "chronographia-axis-tick";
    tick.style.position = "absolute";
    tick.style.left = percentAt(startOfYear(year));
    tick.textContent = String(year);
    axis.append(tick);
  }
  root.append(axis);

  const thread = document.createElement("div");
  thread.className = "chronographia-thread";
  thread.style.position = "relative";
  root.append(thread);

  function renderItem(item: Item): HTMLElement | undefined {
    // The first listed Milestone the Item has places it. An Item with none of them has no
    // place on the Timeline, so it is left out; the other Items are drawn as usual.
    const placement = placementMilestones
      .map((name) => (Object.hasOwn(item.milestones, name) ? item.milestones[name] : undefined))
      .find((milestone) => milestone !== undefined);
    if (placement === undefined) return undefined;
    // If that Milestone's date cannot be read, the Item is left out too. There is no fallback
    // to a later listed Milestone: only the first one the Item has decides where it sits.
    const placementMs = Date.parse(placement.date);
    if (!Number.isFinite(placementMs)) return undefined;

    const element = document.createElement("div");
    element.className = "chronographia-item";
    element.dataset.itemId = item.id;
    element.style.position = "absolute";
    element.style.left = percentAt(placementMs);
    element.append(...defaultItemContent(item));
    return element;
  }

  const controller = new AbortController();
  const { signal } = controller;
  void dataSource.loadThread({ thread: { kind: "main-view" }, window: visibleRange, signal }).then(
    (response) => {
      if (signal.aborted) return;
      thread.replaceChildren(...response.items.flatMap((item) => renderItem(item) ?? []));
    },
    (error: unknown) => {
      // Once the Timeline has given up on a request, how it ends no longer matters. Other
      // failures stay unhandled, so they show in the console, until loading errors are designed.
      if (!signal.aborted) throw error;
    },
  );

  return {
    destroy() {
      controller.abort();
      root.remove();
    },
  };
}
