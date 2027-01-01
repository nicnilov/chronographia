import type { Item } from "./item.ts";
import { type Extent, firstFreeTier, type Stacking } from "./stacking.ts";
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

/**
 * A drawn Item, with the time it is placed at. `Kind` is the union of the Milestone kinds declared
 * on the Timeline.
 */
export interface PlacedItem<Kind extends string = string, Data = unknown> {
  readonly item: Item<Kind, Data>;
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

function placeItem<Kind extends string, Data>(
  item: Item<Kind, Data>,
  milestoneKinds: readonly Kind[],
  timeModel: TimeModel,
): PlacedItem<Kind, Data> | undefined {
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

/** Where a drawn Item was stacked: its Tier, the time its box covers, and how tall it is. */
interface Stacked {
  readonly tier: number;
  readonly extent: Extent;
  readonly heightPx: number;
}

/**
 * Stacks drawn Items, whose elements are in the document, so that no two boxes overlap: each
 * Item's box covers a stretch of time at the current zoom, and `stacking` gives it a Tier,
 * leaving the Items in `stacked` in theirs. Returns each of `placedItems` with where it was
 * stacked.
 */
function stackItems(
  placedItems: readonly PlacedItem[],
  msPerPx: number,
  stacking: Stacking,
  stacked: ReadonlyMap<PlacedItem, Stacked> = new Map(),
): [PlacedItem, Stacked][] {
  const measured = placedItems.map((placed) => {
    const box = placed.element.getBoundingClientRect();
    const extent = { startMs: placed.placementMs, endMs: placed.placementMs + box.width * msPerPx };
    return { placed, extent, heightPx: box.height };
  });
  const tiers = stacking(
    measured.map(({ extent }) => extent),
    [...stacked.values()],
  );
  return measured.map(({ placed, extent, heightPx }, index) => [
    placed,
    { tier: tiers[index] ?? 0, extent, heightPx },
  ]);
}

/**
 * Sets each stacked Item's top, with each Tier below the one above, as tall as its tallest box.
 * Returns how tall the Tiers are together, in pixels.
 */
function placeTiers(stacked: ReadonlyMap<PlacedItem, Stacked>): number {
  const tierHeightsPx: number[] = [];
  for (const { tier, heightPx } of stacked.values())
    tierHeightsPx[tier] = Math.max(tierHeightsPx[tier] ?? 0, heightPx);
  const tierTopsPx: number[] = [];
  let topPx = 0;
  for (let tier = 0; tier < tierHeightsPx.length; tier++) {
    tierTopsPx[tier] = topPx;
    // A Tier no Item was given is left with no height.
    topPx += tierHeightsPx[tier] ?? 0;
  }
  for (const [placed, { tier }] of stacked) placed.element.style.top = `${tierTopsPx[tier] ?? 0}px`;
  return topPx;
}

/**
 * A Thread's band, holding its drawn Items at their places in time, stacked so none overlap. It
 * is as tall as its Tiers: its height is set each time the Items are stacked, and host CSS can
 * still give it a `min-height`. `Kind` is the union of the Milestone kinds declared on the
 * Timeline.
 */
export interface ThreadBand<Kind extends string = string, Data = unknown> {
  readonly element: HTMLElement;
  /**
   * Draws these Items beside those already drawn, placed across the visible range. An Item
   * already drawn, by id, is left as it is. At the scale the drawn Items were stacked at, the new
   * Items are stacked around them, so no drawn Item moves to another Tier.
   */
  addItems(items: readonly Item<Kind, Data>[], range: VisibleRange): void;
  /**
   * Moves the drawn Items to where they sit across the visible range. They are stacked anew
   * only when the scale has changed, by a zoom or a resize, so panning never moves an Item
   * between Tiers. Returns whether they were stacked anew.
   */
  position(range: VisibleRange): boolean;
  /** The drawn Item that `node` is part of, if any. */
  placedItemAt(node: Node): PlacedItem<Kind, Data> | undefined;
  /** The drawn Item with this id, if any. */
  placedItemWithId(id: string): PlacedItem<Kind, Data> | undefined;
}

export function createThreadBand<Kind extends string, Data>(
  milestoneKinds: readonly Kind[],
  timeModel: TimeModel,
  stacking: Stacking = firstFreeTier,
): ThreadBand<Kind, Data> {
  const element = document.createElement("div");
  element.className = "chronographia-thread";
  element.style.position = "relative";

  let placedItems: PlacedItem<Kind, Data>[] = [];
  /** Where each drawn Item was stacked, at the scale in `stackedAt`. */
  let stacked = new Map<PlacedItem, Stacked>();
  /** The scale the drawn Items were last stacked at, if they have been since being drawn. */
  let stackedAt: { readonly durationMs: number; readonly widthPx: number } | undefined;

  /** The time one pixel covers at the visible range's duration, for a band `widthPx` wide. */
  function msPerPx(range: VisibleRange, widthPx: number): number {
    // With no width yet, nothing is laid out, so every box is taken to cover no time.
    return widthPx > 0 ? range.durationMs / widthPx : 0;
  }

  /** Sets the Thread's height to hold its Tiers, placing each stacked Item in its Tier. */
  function placeStackedItems(): void {
    element.style.height = `${placeTiers(stacked)}px`;
  }

  function position(range: VisibleRange): boolean {
    const widthPx = element.getBoundingClientRect().width;
    const restack = stackedAt?.durationMs !== range.durationMs || stackedAt.widthPx !== widthPx;
    if (restack) {
      stacked = new Map(stackItems(placedItems, msPerPx(range, widthPx), stacking));
      placeStackedItems();
      stackedAt = { durationMs: range.durationMs, widthPx };
    }
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
    return restack;
  }

  return {
    element,
    addItems(items, range) {
      const drawnIds = new Set(placedItems.map((placed) => placed.item.id));
      const newItems: PlacedItem<Kind, Data>[] = [];
      for (const item of items) {
        if (drawnIds.has(item.id)) continue;
        drawnIds.add(item.id);
        const placed = placeItem(item, milestoneKinds, timeModel);
        if (placed) newItems.push(placed);
      }
      if (newItems.length === 0) return;
      placedItems = [...placedItems, ...newItems];
      // In the document first, so their boxes can be measured for stacking.
      element.append(...newItems.map((placed) => placed.element));
      const widthPx = element.getBoundingClientRect().width;
      if (stackedAt?.durationMs === range.durationMs && stackedAt.widthPx === widthPx) {
        // Stacked around the drawn Items, which keep their Tiers, so none jumps while panning.
        const newlyStacked = stackItems(newItems, msPerPx(range, widthPx), stacking, stacked);
        for (const [placed, where] of newlyStacked) stacked.set(placed, where);
        placeStackedItems();
      }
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
