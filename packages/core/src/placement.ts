import type { Item } from "./item.ts";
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
export interface PlacedItem<Kind extends string = string> {
  readonly item: Item<Kind>;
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

function placeItem<Kind extends string>(
  item: Item<Kind>,
  milestoneKinds: readonly Kind[],
  timeModel: TimeModel,
): PlacedItem<Kind> | undefined {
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
 * A Thread's band, holding its drawn Items at their places in time. `Kind` is the union of the
 * Milestone kinds declared on the Timeline.
 */
export interface ThreadBand<Kind extends string = string> {
  readonly element: HTMLElement;
  /** Replaces the drawn Items with these, placed across the visible range. */
  drawItems(items: readonly Item<Kind>[], range: VisibleRange): void;
  /** Moves the drawn Items to where they sit across the visible range. */
  position(range: VisibleRange): void;
  /** The drawn Item that `node` is part of, if any. */
  placedItemAt(node: Node): PlacedItem<Kind> | undefined;
  /** The drawn Item with this id, if any. */
  placedItemWithId(id: string): PlacedItem<Kind> | undefined;
}

export function createThreadBand<Kind extends string>(
  milestoneKinds: readonly Kind[],
  timeModel: TimeModel,
): ThreadBand<Kind> {
  const element = document.createElement("div");
  element.className = "chronographia-thread";
  element.style.position = "relative";

  let placedItems: PlacedItem<Kind>[] = [];

  function position(range: VisibleRange): void {
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
  }

  return {
    element,
    drawItems(items, range) {
      placedItems = items.flatMap((item) => placeItem(item, milestoneKinds, timeModel) ?? []);
      position(range);
      element.replaceChildren(...placedItems.map((placed) => placed.element));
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
