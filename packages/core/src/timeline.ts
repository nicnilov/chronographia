import { createAxis } from "./axis.ts";
import { createCardPopup } from "./card.ts";
import type { DataSource, TimeRange } from "./data-source.ts";
import {
  clickWithoutDragging,
  panByDragging,
  scrollByDragging,
  zoomByWheel,
} from "./interaction.ts";
import { createThreadBand } from "./placement.ts";
import { calendarTimeModel } from "./time-model.ts";
import type { VisibleRange, ZoomBounds } from "./visible-range.ts";

/**
 * How a Timeline is set up. `Kind` is the union of the Milestone kinds it declares, inferred from
 * `milestoneKinds`.
 */
export interface TimelineOptions<Kind extends string = string> {
  /** The element the Timeline mounts into. */
  readonly container: HTMLElement;
  /**
   * Answers the Timeline's requests for Items, which are assumed valid (ADR-0003).
   */
  readonly dataSource: NoInfer<DataSource<Kind>>;
  /**
   * Every Milestone kind an Item may have, such as `["development-start", "first-flight"]`, in
   * placement priority order (ADR-0003). An Item is placed at its Placement Milestone, the first
   * of these kinds it has.
   */
  readonly milestoneKinds: readonly Kind[];
  /**
   * The stretch of time shown at first. The viewer can pan it by dragging and zoom it with
   * the wheel. Its duration must lie within `zoomBounds`.
   */
  readonly visibleRange: TimeRange;
  /** How far the viewer can zoom: the shortest and longest stretch of time the Timeline shows. */
  readonly zoomBounds: ZoomBounds;
}

export interface Timeline {
  /** Removes the Timeline from its container. */
  destroy(): void;
}

export function createTimeline<const Kind extends string>(
  options: TimelineOptions<Kind>,
): Timeline {
  const { dataSource, milestoneKinds, visibleRange, zoomBounds } = options;
  // The calendar model is the only Time Model so far.
  const timeModel = calendarTimeModel;
  const initialStartMs = timeModel.timeOfInstant(visibleRange.start);
  const initialEndMs = timeModel.timeOfInstant(visibleRange.end);
  if (initialStartMs === undefined || initialEndMs === undefined) {
    throw new RangeError("createTimeline: visibleRange start and end must be valid dates");
  }
  if (initialEndMs <= initialStartMs) {
    throw new RangeError("createTimeline: visibleRange must start before it ends");
  }
  const { minDurationMs, maxDurationMs } = zoomBounds;
  if (!(minDurationMs > 0 && Number.isFinite(maxDurationMs) && minDurationMs <= maxDurationMs)) {
    throw new RangeError(
      "createTimeline: zoomBounds must have a positive minDurationMs no greater than a finite maxDurationMs",
    );
  }
  const initialDurationMs = initialEndMs - initialStartMs;
  if (initialDurationMs < minDurationMs || initialDurationMs > maxDurationMs) {
    throw new RangeError("createTimeline: visibleRange must last within zoomBounds");
  }
  // Panning moves the visible range and zooming changes its duration.
  let range: VisibleRange = { startMs: initialStartMs, durationMs: initialDurationMs };

  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  root.style.position = "relative";
  // The Timeline keeps the height its container is given. Threads grow to hold their Tiers, so
  // when they are taller than that, the Timeline scrolls vertically, with the axis pinned.
  root.style.height = "100%";
  root.style.overflowY = "auto";
  // Items and ticks panned out of the visible range are hidden rather than drawn beside it.
  root.style.overflowX = "hidden";
  options.container.append(root);

  const axis = createAxis(timeModel);
  root.append(axis.element);
  axis.render(range);

  const thread = createThreadBand(milestoneKinds, timeModel);
  root.append(thread.element);

  const card = createCardPopup(root);

  /**
   * Draws the axis, the Items and an open Card across the visible range. A zoom or a resize
   * may stack the Items anew, and an open Card then follows its Item to its Tier; a pan leaves
   * every Item in its Tier.
   */
  function layOut(): void {
    axis.render(range);
    if (thread.position(range)) card.reanchor(thread.placedItemWithId, range);
    else card.position(range);
  }

  // Items are placed in percent, so they follow a resize across by themselves, but how many
  // ticks fit, and which Items' boxes overlap, depends on the width. This also draws the ticks
  // and stacks the Items for a Timeline mounted before it had one.
  const resizeObserver =
    typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(layOut);
  resizeObserver?.observe(root);

  /** Moves the axis, the drawn Items and an open Card to a new visible range. */
  function moveTo(newRange: VisibleRange): void {
    range = newRange;
    layOut();
  }

  // A press on the vertical scrollbar, which lies past the room inside the Timeline, is left to
  // the scrollbar, which scrolls the Threads its own way: it does not pan, and does not scroll
  // as a drag would. Added before the other pointer handling, so it can stop it.
  root.addEventListener("pointerdown", (event) => {
    if (event.target !== root || root.clientWidth === 0) return;
    const insidePx = event.clientX - root.getBoundingClientRect().left - root.clientLeft;
    if (insidePx >= root.clientWidth) event.stopImmediatePropagation();
  });

  // The Thread spans the visible range, and unlike the Timeline it leaves out a vertical
  // scrollbar.
  const timeArea = thread.element;
  panByDragging(root, {
    timeArea,
    visibleRange: () => range,
    panTo: (startMs) => moveTo({ ...range, startMs }),
  });
  // The same drag scrolls the Threads vertically when they are taller than the Timeline.
  scrollByDragging(root);
  zoomByWheel(root, zoomBounds, { timeArea, visibleRange: () => range, zoomTo: moveTo });
  // Clicking an Item opens its Card, replacing any open one; clicking elsewhere on the
  // Timeline closes it. The Card handles the clicks that belong to it.
  clickWithoutDragging(root, (pressedNode, event) => {
    if (card.ownsClick(pressedNode, event)) return;
    const placed = thread.placedItemAt(pressedNode);
    if (placed) card.open(placed, range);
    else card.close();
  });

  const controller = new AbortController();
  const { signal } = controller;
  void dataSource.loadThread({ thread: { kind: "main-view" }, window: visibleRange, signal }).then(
    (response) => {
      if (signal.aborted) return;
      thread.drawItems(response.items, range);
      // An open Card follows its Item to the newly drawn Items, or closes if it is gone.
      card.reanchor(thread.placedItemWithId, range);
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
      card.close();
      resizeObserver?.disconnect();
      root.remove();
    },
  };
}
