import type { Item } from "./item.js";
import type { TimeModel } from "./time-model.js";
import { percentAt, type VisibleRange } from "./visible-range.js";

/** A drawn Item, with the time it is placed at. */
interface PlacedItem {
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
  placementMilestones: readonly string[],
  timeModel: TimeModel,
): PlacedItem | undefined {
  // The first listed Milestone the Item has places it. An Item with none of them has no
  // place on the Timeline, so it is left out; the other Items are drawn as usual.
  const placement = placementMilestones
    .map((name) => (Object.hasOwn(item.milestones, name) ? item.milestones[name] : undefined))
    .find((milestone) => milestone !== undefined);
  if (placement === undefined) return undefined;
  // If that Milestone's date cannot be read, the Item is left out too. There is no fallback
  // to a later listed Milestone: only the first one the Item has decides where it sits.
  const placementMs = timeModel.timeOf(placement);
  if (placementMs === undefined) return undefined;

  const element = document.createElement("div");
  element.className = "chronographia-item";
  element.dataset.itemId = item.id;
  element.style.position = "absolute";
  element.append(...defaultItemContent(item));
  return { element, placementMs };
}

/** A Thread's band, holding its drawn Items at their places in time. */
export interface ThreadBand {
  readonly element: HTMLElement;
  /** Replaces the drawn Items with these, placed across the visible range. */
  drawItems(items: readonly Item[], range: VisibleRange): void;
  /** Moves the drawn Items to where they sit across the visible range. */
  position(range: VisibleRange): void;
}

export function createThreadBand(
  placementMilestones: readonly string[],
  timeModel: TimeModel,
): ThreadBand {
  const element = document.createElement("div");
  element.className = "chronographia-thread";
  element.style.position = "relative";

  let placedItems: PlacedItem[] = [];

  function position(range: VisibleRange): void {
    for (const placed of placedItems)
      placed.element.style.left = percentAt(range, placed.placementMs);
  }

  return {
    element,
    drawItems(items, range) {
      placedItems = items.flatMap((item) => placeItem(item, placementMilestones, timeModel) ?? []);
      position(range);
      element.replaceChildren(...placedItems.map((placed) => placed.element));
    },
    position,
  };
}
