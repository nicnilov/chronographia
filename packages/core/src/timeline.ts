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
  /** The stretch of time shown at first. The viewer can pan it by dragging. */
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

/** The stretch of time the Timeline shows, in milliseconds. */
interface VisibleRange {
  readonly startMs: number;
  readonly durationMs: number;
}

/** A drawn Item, with the time it is placed at. */
interface PlacedItem {
  readonly element: HTMLElement;
  readonly placementMs: number;
}

/**
 * Lets the viewer pan by dragging across `root` with the main button: the time under the
 * pointer when the drag starts stays under it. Each move reports the visible range's new start.
 */
function panByDragging(
  root: HTMLElement,
  timeline: { visibleRange(): VisibleRange; panTo(startMs: number): void },
): void {
  let drag:
    | {
        readonly pointerId: number;
        readonly clientX: number;
        readonly rangeAtPointerDown: VisibleRange;
        readonly widthPx: number;
      }
    | undefined;
  root.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    // Measured once per drag, so a move does not force a layout.
    const widthPx = root.getBoundingClientRect().width;
    if (widthPx <= 0) return;
    drag = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      rangeAtPointerDown: timeline.visibleRange(),
      widthPx,
    };
    // Keeps the drag going when the pointer leaves the Timeline, and stops text selection.
    root.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  root.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    const { startMs, durationMs } = drag.rangeAtPointerDown;
    timeline.panTo(startMs - ((event.clientX - drag.clientX) * durationMs) / drag.widthPx);
  });
  function endDrag(event: PointerEvent): void {
    if (event.pointerId === drag?.pointerId) drag = undefined;
  }
  root.addEventListener("pointerup", endDrag);
  root.addEventListener("pointercancel", endDrag);
  root.addEventListener("lostpointercapture", endDrag);
  // An Item's image would otherwise start the browser's own drag and drop.
  root.addEventListener("dragstart", (event) => event.preventDefault());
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
  const initialStartMs = visibleRange.start.getTime();
  const initialEndMs = visibleRange.end.getTime();
  if (!Number.isFinite(initialStartMs) || !Number.isFinite(initialEndMs)) {
    throw new RangeError("createTimeline: visibleRange start and end must be valid dates");
  }
  if (initialEndMs <= initialStartMs) {
    throw new RangeError("createTimeline: visibleRange must start before it ends");
  }
  // Panning moves the visible range; its duration stays the same until zooming is added.
  let range: VisibleRange = { startMs: initialStartMs, durationMs: initialEndMs - initialStartMs };

  /** Where a point in time sits across the visible range, in percent. */
  function percentAt(timeMs: number): string {
    return `${((timeMs - range.startMs) / range.durationMs) * 100}%`;
  }

  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  // Items and ticks panned out of the visible range are hidden rather than drawn beside it.
  root.style.position = "relative";
  root.style.overflow = "hidden";
  options.container.append(root);

  const axis = document.createElement("div");
  axis.className = "chronographia-axis";
  axis.style.position = "relative";
  root.append(axis);

  /** Labels every year that begins within the visible range. */
  function renderAxis(): void {
    const shown = {
      start: new Date(range.startMs),
      end: new Date(range.startMs + range.durationMs),
    };
    axis.replaceChildren(
      ...yearsWithin(shown).map((year) => {
        const tick = document.createElement("div");
        tick.className = "chronographia-axis-tick";
        tick.style.position = "absolute";
        tick.style.left = percentAt(startOfYear(year));
        tick.textContent = String(year);
        return tick;
      }),
    );
  }
  renderAxis();

  const thread = document.createElement("div");
  thread.className = "chronographia-thread";
  thread.style.position = "relative";
  root.append(thread);

  let placedItems: PlacedItem[] = [];

  function positionItems(): void {
    for (const { element, placementMs } of placedItems) element.style.left = percentAt(placementMs);
  }

  function placeItem(item: Item): PlacedItem | undefined {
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
    element.append(...defaultItemContent(item));
    return { element, placementMs };
  }

  panByDragging(root, {
    visibleRange: () => range,
    panTo(startMs) {
      range = { ...range, startMs };
      renderAxis();
      positionItems();
    },
  });

  const controller = new AbortController();
  const { signal } = controller;
  void dataSource.loadThread({ thread: { kind: "main-view" }, window: visibleRange, signal }).then(
    (response) => {
      if (signal.aborted) return;
      placedItems = response.items.flatMap((item) => placeItem(item) ?? []);
      positionItems();
      thread.replaceChildren(...placedItems.map(({ element }) => element));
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
