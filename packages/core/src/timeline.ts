import { createAxis } from "./axis.ts";
import { createCardPopup, type CardRenderer } from "./card.ts";
import type { DataSource, TimeRange } from "./data-source.ts";
import { clickWithoutDragging, panByDragging, zoomByWheel } from "./interaction.ts";
import { createThreadBand } from "./placement.ts";
import { calendarTimeModel, type TimeBoundsMs, type TimeModel } from "./time-model.ts";
import { keepWithin, type VisibleRange, type ZoomBounds } from "./visible-range.ts";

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
   * the wheel. Its duration must lie within `zoomBounds`, and it must lie within `timeBounds`.
   */
  readonly visibleRange: TimeRange;
  /**
   * How far the viewer can zoom: the shortest and longest stretch of time the Timeline shows.
   * Zooming out also stops once the visible range fills `timeBounds`, even if `maxDurationMs` is
   * longer.
   */
  readonly zoomBounds: ZoomBounds;
  /**
   * The stretch of time the viewer can pan and zoom within, such as the years an application's
   * history covers: the visible range never starts before it or ends after it. Panning stops at
   * its edges, and zooming out near an edge shifts the visible range to keep it inside. Left
   * out, it is the whole supported time range, the whole calendar years JS Date can hold: from
   * the start of year -271820 to the end of year 275759 (UTC). It must lie within that range, and
   * last at least `zoomBounds.minDurationMs`.
   */
  readonly timeBounds?: TimeRange;
  /**
   * Draws the content of an Item's Card. The library still opens, closes and places the Card
   * around it. Without one, the Card shows the Item's image, title and short description.
   */
  readonly renderCard?: CardRenderer<NoInfer<Kind>>;
}

export interface Timeline {
  /** Removes the Timeline from its container. */
  destroy(): void;
}

/** The option named `name`, a TimeRange, in the Time Model's milliseconds, checked. */
function readTimeRange(range: TimeRange, name: string, timeModel: TimeModel): TimeBoundsMs {
  const startMs = timeModel.timeOfInstant(range.start);
  const endMs = timeModel.timeOfInstant(range.end);
  if (startMs === undefined || endMs === undefined) {
    throw new RangeError(`createTimeline: ${name} start and end must be valid dates`);
  }
  if (endMs <= startMs) {
    throw new RangeError(`createTimeline: ${name} must start before it ends`);
  }
  return { startMs, endMs };
}

/**
 * The time bounds the visible range is kept within, with the name error messages give them: the
 * host's `timeBounds`, checked, or else the Time Model's supported time range.
 */
function resolveTimeBounds(
  timeBounds: TimeRange | undefined,
  timeModel: TimeModel,
): { readonly bounds: TimeBoundsMs; readonly name: string } {
  const supported = timeModel.supportedRange;
  if (!timeBounds) return { bounds: supported, name: "the supported time range" };
  const bounds = readTimeRange(timeBounds, "timeBounds", timeModel);
  if (bounds.startMs < supported.startMs || bounds.endMs > supported.endMs) {
    throw new RangeError("createTimeline: timeBounds must lie within the supported time range");
  }
  return { bounds, name: "timeBounds" };
}

export function createTimeline<const Kind extends string>(
  options: TimelineOptions<Kind>,
): Timeline {
  const { dataSource, milestoneKinds, visibleRange, zoomBounds } = options;
  // The calendar model is the only Time Model so far.
  const timeModel = calendarTimeModel;
  const { bounds: timeBounds, name: timeBoundsName } = resolveTimeBounds(
    options.timeBounds,
    timeModel,
  );
  const { startMs: initialStartMs, endMs: initialEndMs } = readTimeRange(
    visibleRange,
    "visibleRange",
    timeModel,
  );
  const { minDurationMs, maxDurationMs } = zoomBounds;
  if (!(minDurationMs > 0 && Number.isFinite(maxDurationMs) && minDurationMs <= maxDurationMs)) {
    throw new RangeError(
      "createTimeline: zoomBounds must have a positive minDurationMs no greater than a finite maxDurationMs",
    );
  }
  if (timeBounds.endMs - timeBounds.startMs < minDurationMs) {
    throw new RangeError("createTimeline: timeBounds must last at least zoomBounds.minDurationMs");
  }
  const initialDurationMs = initialEndMs - initialStartMs;
  if (initialDurationMs < minDurationMs || initialDurationMs > maxDurationMs) {
    throw new RangeError("createTimeline: visibleRange must last within zoomBounds");
  }
  if (initialStartMs < timeBounds.startMs || initialEndMs > timeBounds.endMs) {
    throw new RangeError(`createTimeline: visibleRange must lie within ${timeBoundsName}`);
  }
  // Panning moves the visible range and zooming changes its duration.
  let range: VisibleRange = { startMs: initialStartMs, durationMs: initialDurationMs };

  const root = document.createElement("div");
  root.className = "chronographia-timeline";
  // Items and ticks panned out of the visible range are hidden rather than drawn beside it.
  root.style.position = "relative";
  root.style.overflow = "hidden";
  options.container.append(root);

  const axis = createAxis(timeModel);
  root.append(axis.element);
  axis.render(range);

  const thread = createThreadBand(milestoneKinds, timeModel);
  root.append(thread.element);

  const card = createCardPopup<Kind>(root, options.renderCard);

  // Items are placed in percent, so they follow a resize by themselves, but how many ticks fit
  // depends on the width. This also draws the ticks for a Timeline mounted before it had one.
  const resizeObserver =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver(() => axis.render(range));
  resizeObserver?.observe(root);

  /** Moves the axis, the drawn Items and an open Card to a new visible range. */
  function moveTo(newRange: VisibleRange): void {
    range = newRange;
    axis.render(range);
    thread.position(range);
    card.position(range);
  }

  panByDragging(root, {
    visibleRange: () => range,
    panTo: (startMs) => moveTo(keepWithin({ ...range, startMs }, timeBounds)),
  });
  // Zooming out stops once the visible range fills the time bounds, even if zoomBounds allow a
  // longer one, and a zoom near an edge shifts the range to keep it inside.
  const boundedZoom: ZoomBounds = {
    minDurationMs,
    maxDurationMs: Math.min(maxDurationMs, timeBounds.endMs - timeBounds.startMs),
  };
  zoomByWheel(root, boundedZoom, {
    visibleRange: () => range,
    zoomTo: (newRange) => moveTo(keepWithin(newRange, timeBounds)),
  });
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
