import type { Item } from "./item.ts";
import { firstFreeTier, type Stacking } from "./stacking.ts";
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

/**
 * Stacks drawn Items, whose elements are in the document, so that no two boxes overlap: each
 * Item's box covers a stretch of time at the current zoom, `stacking` gives it a Tier, and each
 * Tier sits below the one above, as tall as its tallest box. Returns how tall the Tiers are
 * together, in pixels.
 */
function stackItems(
  placedItems: readonly PlacedItem[],
  msPerPx: number,
  stacking: Stacking,
): number {
  const measured = placedItems.map((placed) => ({
    placed,
    box: placed.element.getBoundingClientRect(),
  }));
  const tiers = stacking(
    measured.map(({ placed, box }) => ({
      startMs: placed.placementMs,
      endMs: placed.placementMs + box.width * msPerPx,
    })),
  );
  const stacked = measured.map((measuredItem, index) => ({
    ...measuredItem,
    tier: tiers[index] ?? 0,
  }));

  const tierHeightsPx: number[] = [];
  for (const { box, tier } of stacked)
    tierHeightsPx[tier] = Math.max(tierHeightsPx[tier] ?? 0, box.height);
  const tierTopsPx: number[] = [];
  let topPx = 0;
  for (let tier = 0; tier < tierHeightsPx.length; tier++) {
    tierTopsPx[tier] = topPx;
    // A Tier no Item was given is left with no height.
    topPx += tierHeightsPx[tier] ?? 0;
  }
  for (const { placed, tier } of stacked) placed.element.style.top = `${tierTopsPx[tier] ?? 0}px`;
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
  /** Replaces the drawn Items with these, placed across the visible range. */
  drawItems(items: readonly Item<Kind, Data>[], range: VisibleRange): void;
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
  /** The scale the drawn Items were last stacked at, if they have been since being drawn. */
  let stackedAt: { readonly durationMs: number; readonly widthPx: number } | undefined;

  function position(range: VisibleRange): boolean {
    const widthPx = element.getBoundingClientRect().width;
    const restack = stackedAt?.durationMs !== range.durationMs || stackedAt.widthPx !== widthPx;
    if (restack) {
      // With no width yet, nothing is laid out, so every box is taken to cover no time.
      const heightPx = stackItems(
        placedItems,
        widthPx > 0 ? range.durationMs / widthPx : 0,
        stacking,
      );
      element.style.height = `${heightPx}px`;
      stackedAt = { durationMs: range.durationMs, widthPx };
    }
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
    return restack;
  }

  return {
    element,
    drawItems(items, range) {
      placedItems = items.flatMap((item) => placeItem(item, milestoneKinds, timeModel) ?? []);
      // Stacked from scratch, which is fine while the Items are loaded once. When windows load
      // while panning (#20), an Item arriving at the left edge could push later Items to other
      // Tiers, so this will need to keep the Tiers already given.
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
