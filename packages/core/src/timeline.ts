import { createAxis } from "./axis.js";
import type { DataSource, TimeRange } from "./data-source.js";
import { panByDragging } from "./interaction.js";
import { createItemPlacement } from "./placement.js";
import { calendarTimeModel } from "./time-model.js";
import type { VisibleRange } from "./visible-range.js";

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

export function createTimeline(options: TimelineOptions): Timeline {
  const { dataSource, placementMilestones, visibleRange } = options;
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
  // Panning moves the visible range; its duration stays the same until zooming is added.
  let range: VisibleRange = { startMs: initialStartMs, durationMs: initialEndMs - initialStartMs };

  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  // Items and ticks panned out of the visible range are hidden rather than drawn beside it.
  root.style.position = "relative";
  root.style.overflow = "hidden";
  options.container.append(root);

  const axis = createAxis(timeModel);
  root.append(axis.element);
  axis.render(range);

  const items = createItemPlacement(placementMilestones, timeModel);
  root.append(items.element);

  panByDragging(root, {
    visibleRange: () => range,
    panTo(startMs) {
      range = { ...range, startMs };
      axis.render(range);
      items.position(range);
    },
  });

  const controller = new AbortController();
  const { signal } = controller;
  void dataSource.loadThread({ thread: { kind: "main-view" }, window: visibleRange, signal }).then(
    (response) => {
      if (signal.aborted) return;
      items.show(response.items, range);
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
