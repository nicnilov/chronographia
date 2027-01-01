import type { Item } from "./item.ts";
import { firstFreeRow, type Stacking } from "./stacking.ts";
import { calendarTimeModel, type TimeModel } from "./time-model.ts";
import { percentAt, type VisibleRange } from "./visible-range.ts";

/**
 * Where an Item sits on the time scale of `timeModel`: the time of its Placement Milestone, the
 * first Milestone it has in the order of `milestoneKinds`.
 *
 * Returns undefined when the Item has no Placement Milestone, or when the Time Model cannot read
 * its date. There is no fallback to a later kind: only the first one the Item has decides where it
 * sits.
 */
function placementTimeIn(
  item: Item,
  milestoneKinds: readonly string[],
  timeModel: TimeModel,
): number | undefined {
  // Object.hasOwn, so a kind like "constructor" cannot match a built-in property.
  const placement = milestoneKinds
    .map((kind) => (Object.hasOwn(item.milestones, kind) ? item.milestones[kind] : undefined))
    .find((milestone) => milestone !== undefined);
  if (placement === undefined) return undefined;
  return timeModel.timeOf(placement);
}

/**
 * Where an Item sits on the Timeline, in milliseconds since 1970-01-01 UTC: the time of its
 * Placement Milestone, the first Milestone it has in the order of `milestoneKinds`, read by the
 * calendar Time Model (a date `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, at the start of that day UTC).
 *
 * Returns undefined when the Item has no Placement Milestone, which valid data rules out
 * (ADR-0003), or when its date cannot be read. There is no fallback to a later kind: only the
 * first one the Item has decides where it sits.
 *
 * The Timeline places Items with it, and a Data Source that answers windowed requests can use
 * it to pick the Items within a window by the same rules.
 */
export function placementTime<Kind extends string>(
  item: Item<Kind>,
  milestoneKinds: readonly NoInfer<Kind>[],
): number | undefined {
  return placementTimeIn(item, milestoneKinds, calendarTimeModel);
}

/** A drawn Item, with the time it is placed at. */
export interface PlacedItem {
  readonly item: Item;
  readonly element: HTMLElement;
  readonly placementMs: number;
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

function placeItem(
  item: Item,
  milestoneKinds: readonly string[],
  timeModel: TimeModel,
): PlacedItem | undefined {
  // An Item with no Placement Milestone, or one whose date cannot be read, is left out. The other
  // Items are drawn as usual.
  const placementMs = placementTimeIn(item, milestoneKinds, timeModel);
  if (placementMs === undefined) return undefined;

  const element = document.createElement("div");
  element.className = "chronographia-item";
  element.dataset.itemId = item.id;
  element.style.position = "absolute";
  element.append(...defaultItemContent(item));
  return { item, element, placementMs };
}

/**
 * Stacks drawn Items, whose elements are in the document, so that no two boxes overlap: each
 * Item's box covers a stretch of time at the current zoom, `stacking` gives it a row, and each
 * row sits below the one above, as tall as its tallest box.
 */
function stackItems(placedItems: readonly PlacedItem[], msPerPx: number, stacking: Stacking): void {
  const boxes = placedItems.map((placed) => placed.element.getBoundingClientRect());
  const rows = stacking(
    placedItems.map((placed, index) => ({
      startMs: placed.placementMs,
      endMs: placed.placementMs + (boxes[index]?.width ?? 0) * msPerPx,
    })),
  );

  const rowHeightsPx: number[] = [];
  rows.forEach((row, index) => {
    rowHeightsPx[row] = Math.max(rowHeightsPx[row] ?? 0, boxes[index]?.height ?? 0);
  });
  const rowTopsPx: number[] = [];
  let topPx = 0;
  for (let row = 0; row < rowHeightsPx.length; row++) {
    rowTopsPx[row] = topPx;
    topPx += rowHeightsPx[row] ?? 0;
  }
  placedItems.forEach((placed, index) => {
    placed.element.style.top = `${rowTopsPx[rows[index] ?? 0] ?? 0}px`;
  });
}

/** A Thread's band, holding its drawn Items at their places in time, stacked so none overlap. */
export interface ThreadBand {
  readonly element: HTMLElement;
  /** Replaces the drawn Items with these, placed across the visible range. */
  drawItems(items: readonly Item[], range: VisibleRange): void;
  /**
   * Moves the drawn Items to where they sit across the visible range. They are stacked anew
   * only when the scale has changed, by a zoom or a resize, so panning never moves an Item
   * between rows.
   */
  position(range: VisibleRange): void;
  /** The drawn Item that `node` is part of, if any. */
  placedItemAt(node: Node): PlacedItem | undefined;
  /** The drawn Item with this id, if any. */
  placedItemWithId(id: string): PlacedItem | undefined;
}

export function createThreadBand(
  milestoneKinds: readonly string[],
  timeModel: TimeModel,
  stacking: Stacking = firstFreeRow,
): ThreadBand {
  const element = document.createElement("div");
  element.className = "chronographia-thread";
  element.style.position = "relative";

  let placedItems: PlacedItem[] = [];
  /** The scale the drawn Items were last stacked at, if they have been since being drawn. */
  let stackedAt: { readonly durationMs: number; readonly widthPx: number } | undefined;

  function position(range: VisibleRange): void {
    const widthPx = element.getBoundingClientRect().width;
    if (stackedAt?.durationMs !== range.durationMs || stackedAt.widthPx !== widthPx) {
      // With no width yet, nothing is laid out, so every box is taken to cover no time.
      stackItems(placedItems, widthPx > 0 ? range.durationMs / widthPx : 0, stacking);
      stackedAt = { durationMs: range.durationMs, widthPx };
    }
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
  }

  return {
    element,
    drawItems(items, range) {
      placedItems = items.flatMap((item) => placeItem(item, milestoneKinds, timeModel) ?? []);
      // In the document first, so their boxes can be measured for stacking.
      element.replaceChildren(...placedItems.map((placed) => placed.element));
      stackedAt = undefined;
      position(range);
    },
    position,
    placedItemAt(node) {
      return placedItems.find((placed) => placed.element.contains(node));
    },
    placedItemWithId(id) {
      return placedItems.find((placed) => placed.item.id === id);
    },
  };
}
