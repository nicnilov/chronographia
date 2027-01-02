import type { Item } from "./item.ts";
import type { IntervalMs } from "./interval.ts";
import { firstFreeTier, type Stacking, type TieredExtent } from "./stacking.ts";
import { calendarTimeModel, type TimeModel } from "./time-model.ts";
import { fractionAt, percentAt, type VisibleRange } from "./visible-range.ts";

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

/** A drawn Item's box as stacked: its Tier, the time it covers, and how wide and tall it is. */
interface StackedBox {
  readonly tier: number;
  readonly extent: IntervalMs;
  readonly widthPx: number;
  readonly heightPx: number;
}

/** Where a drawn Item's box sits in its Thread's band, in pixels from the band's top left. */
export interface ItemBox {
  readonly leftPx: number;
  readonly topPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

/**
 * Stacks drawn Items, whose elements are in the document, so that no two boxes overlap: each
 * Item's box covers a stretch of time at the current zoom, and `stacking` gives it a Tier,
 * leaving the `alreadyTiered` boxes in theirs. Returns each of `placedItems` with its box as
 * stacked.
 */
function stackItems(
  placedItems: readonly PlacedItem[],
  msPerPx: number,
  stacking: Stacking,
  alreadyTiered: readonly TieredExtent[],
): [PlacedItem, StackedBox][] {
  const measured = placedItems.map((placed) => {
    const box = placed.element.getBoundingClientRect();
    const extent = { startMs: placed.placementMs, endMs: placed.placementMs + box.width * msPerPx };
    return { placed, extent, widthPx: box.width, heightPx: box.height };
  });
  const tiers = stacking(
    measured.map(({ extent }) => extent),
    alreadyTiered,
  );
  return measured.map(({ placed, extent, widthPx, heightPx }, index) => [
    placed,
    { tier: tiers[index] ?? 0, extent, widthPx, heightPx },
  ]);
}

/**
 * Sets each stacked Item's top, with each Tier below the one above, as tall as its tallest box,
 * and makes `band` as tall as the Tiers together. Returns how far down the band each Tier starts.
 */
function placeTiers(
  band: HTMLElement,
  stackedBoxes: ReadonlyMap<PlacedItem, StackedBox>,
): number[] {
  const tierHeightsPx: number[] = [];
  for (const { tier, heightPx } of stackedBoxes.values())
    tierHeightsPx[tier] = Math.max(tierHeightsPx[tier] ?? 0, heightPx);
  const tierTopsPx: number[] = [];
  let topPx = 0;
  for (let tier = 0; tier < tierHeightsPx.length; tier++) {
    tierTopsPx[tier] = topPx;
    // A Tier no Item was given is left with no height.
    topPx += tierHeightsPx[tier] ?? 0;
  }
  for (const [placed, { tier }] of stackedBoxes)
    placed.element.style.top = `${tierTopsPx[tier] ?? 0}px`;
  band.style.height = `${topPx}px`;
  return tierTopsPx;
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
  /**
   * Where the box of the drawn Item with this id sits in the band, as the Items were last
   * positioned, or undefined when no such Item has been drawn and stacked.
   */
  itemBox(id: string): ItemBox | undefined;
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
  /** Each drawn Item's box as stacked, at the scale in `stackedAt`. */
  let stackedBoxes = new Map<PlacedItem, StackedBox>();
  /** The scale the drawn Items were last stacked at, if they have been since being drawn. */
  let stackedAt: { readonly durationMs: number; readonly widthPx: number } | undefined;
  /** How far down the band each Tier starts, as last stacked. */
  let tierTopsPx: number[] = [];
  /** The visible range and the band's width the Items were last positioned across. */
  let positionedAt: { readonly range: VisibleRange; readonly widthPx: number } | undefined;

  /** The time one pixel covers at the visible range's duration, for a band `widthPx` wide. */
  function msPerPx(range: VisibleRange, widthPx: number): number {
    // With no width yet, nothing is laid out, so every box is taken to cover no time.
    return widthPx > 0 ? range.durationMs / widthPx : 0;
  }

  /**
   * The band's width now, and whether the drawn Items were last stacked at the scale it gives
   * with the visible range's duration.
   */
  function measureScale(range: VisibleRange): { widthPx: number; stackedAtScale: boolean } {
    const widthPx = element.getBoundingClientRect().width;
    const stackedAtScale =
      stackedAt?.durationMs === range.durationMs && stackedAt.widthPx === widthPx;
    return { widthPx, stackedAtScale };
  }

  function position(range: VisibleRange): boolean {
    const { widthPx, stackedAtScale } = measureScale(range);
    if (!stackedAtScale) {
      stackedBoxes = new Map(stackItems(placedItems, msPerPx(range, widthPx), stacking, []));
      tierTopsPx = placeTiers(element, stackedBoxes);
      stackedAt = { durationMs: range.durationMs, widthPx };
    }
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
    positionedAt = { range, widthPx };
    return !stackedAtScale;
  }

  function placedItemWithId(id: string): PlacedItem<Kind, Data> | undefined {
    return placedItems.find((placed) => placed.item.id === id);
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
      const { widthPx, stackedAtScale } = measureScale(range);
      if (stackedAtScale) {
        // Stacked around the drawn Items, which keep their Tiers, so none jumps while panning.
        const newlyStacked = stackItems(newItems, msPerPx(range, widthPx), stacking, [
          ...stackedBoxes.values(),
        ]);
        for (const [placed, box] of newlyStacked) stackedBoxes.set(placed, box);
        tierTopsPx = placeTiers(element, stackedBoxes);
      }
      position(range);
    },
    position,
    placedItemAt(node) {
      return placedItems.find((placed) => placed.element.contains(node));
    },
    placedItemWithId,
    itemBox(id) {
      const placed = placedItemWithId(id);
      const box = placed && stackedBoxes.get(placed);
      if (!placed || !box || !positionedAt) return undefined;
      const { range, widthPx } = positionedAt;
      return {
        // Where its `left` percentage puts it across the band.
        leftPx: fractionAt(range, placed.placementMs) * widthPx,
        topPx: tierTopsPx[box.tier] ?? 0,
        widthPx: box.widthPx,
        heightPx: box.heightPx,
      };
    },
  };
}
