import type { Item } from "./item.ts";
import type { PlacedItem } from "./placement.ts";
import { percentAt, percentBeforeEnd, type VisibleRange } from "./visible-range.ts";

/** The default Card renderer: the Item's image, title and short description. */
function defaultCardContent(item: Item, ownerDocument: Document): Node[] {
  const image = ownerDocument.createElement("img");
  image.className = "chronographia-card-image";
  image.src = item.imageUrl;
  // The title is shown alongside, so the image is decorative.
  image.alt = "";

  const title = ownerDocument.createElement("div");
  title.className = "chronographia-card-title";
  title.textContent = item.title;

  const description = ownerDocument.createElement("p");
  description.className = "chronographia-card-description";
  description.textContent = item.description;

  return [image, title, description];
}

/**
 * The Timeline's one Card: a popup showing an Item, placed beside it within `root`. Opening
 * it for another Item replaces what it showed. It closes through its close control, on
 * Escape, and on a click outside `root`; `root` decides what its other clicks do.
 */
export interface CardPopup {
  /** Shows the Card for `placed`'s Item, replacing any Card already open. */
  open(placed: PlacedItem, range: VisibleRange): void;
  /** Closes the Card, if one is open. */
  close(): void;
  /** Moves an open Card to where its Item sits across the visible range. */
  position(range: VisibleRange): void;
  /**
   * Moves an open Card to its Item among newly drawn Items, found by id with
   * `placedItemWithId`, or closes it when its Item is no longer drawn.
   */
  reanchor(placedItemWithId: (id: string) => PlacedItem | undefined, range: VisibleRange): void;
  /**
   * Whether a click on `root` belongs to the open Card: one pressed on `pressedNode` that
   * starts or ends inside the Card. The Card handles such clicks itself.
   */
  ownsClick(pressedNode: Node, event: MouseEvent): boolean;
}

export function createCardPopup(root: HTMLElement): CardPopup {
  const ownerDocument = root.ownerDocument;

  let shown:
    | {
        readonly element: HTMLElement;
        readonly itemId: string;
        placementMs: number;
        /** Whether the Card extends left from its Item, ending at its place in time. */
        readonly extendsLeft: boolean;
        /** Removes the listeners the open Card added to the document. */
        readonly listeners: AbortController;
      }
    | undefined;

  function close(): void {
    shown?.listeners.abort();
    shown?.element.remove();
    shown = undefined;
  }

  /** Closes the Card on Escape and on a click outside `root`, until it closes. */
  function listenForClosing(): AbortController {
    const listeners = new AbortController();
    const { signal } = listeners;
    ownerDocument.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") close();
      },
      { signal },
    );
    ownerDocument.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Node && root.contains(event.target))) close();
      },
      { signal },
    );
    return listeners;
  }

  /**
   * Places the Card vertically on the side of its Item that faces the middle of the
   * Timeline, so it stays in view: below an Item in the top half and above one in the bottom
   * half. It is no taller than the room on that side, so the Timeline does not clip it.
   * When `root` is scrolled vertically, the Card is placed in the scrolled content, so it
   * scrolls along with its Item.
   */
  function placeVertically(element: HTMLElement, itemElement: HTMLElement): void {
    const rootBox = root.getBoundingClientRect();
    const itemBox = itemElement.getBoundingClientRect();
    // Where the Item shows within `root`, and how far `root`'s content is scrolled past that.
    const itemTopPx = itemBox.top - rootBox.top;
    const itemBottomPx = itemBox.bottom - rootBox.top;
    const scrolledPx = root.scrollTop;
    if (itemTopPx + itemBottomPx > rootBox.height) {
      element.style.top = "";
      element.style.bottom = `${rootBox.height - itemTopPx - scrolledPx}px`;
      element.style.maxHeight = `${itemTopPx}px`;
    } else {
      element.style.bottom = "";
      element.style.top = `${itemBottomPx + scrolledPx}px`;
      element.style.maxHeight = `${rootBox.height - itemBottomPx}px`;
    }
  }

  /**
   * Moves an open Card to its Item's place in time: its left edge there when it extends
   * right, its right edge there when it extends left.
   */
  function position(range: VisibleRange): void {
    if (!shown) return;
    const { element, placementMs } = shown;
    if (shown.extendsLeft) element.style.right = percentBeforeEnd(range, placementMs);
    else element.style.left = percentAt(range, placementMs);
  }

  function closeControl(): HTMLButtonElement {
    const button = ownerDocument.createElement("button");
    button.type = "button";
    button.className = "chronographia-card-close";
    button.setAttribute("aria-label", "Close");
    button.textContent = "\u00d7";
    button.addEventListener("click", close);
    return button;
  }

  return {
    open(placed, range) {
      close();
      const element = ownerDocument.createElement("div");
      element.className = "chronographia-card";
      element.setAttribute("role", "dialog");
      element.setAttribute("aria-label", placed.item.title);
      element.dataset.itemId = placed.item.id;
      element.style.position = "absolute";

      const content = ownerDocument.createElement("div");
      content.className = "chronographia-card-content";
      content.append(...defaultCardContent(placed.item, ownerDocument));
      element.append(closeControl(), content);
      // Pressing inside the Card, to select its text, does not start a pan of the Timeline.
      element.addEventListener("pointerdown", (event) => event.stopPropagation());

      root.append(element);
      placeVertically(element, placed.element);
      // The horizontal side is chosen once, as the Card opens, so it does not jump while the
      // Timeline pans: right from an Item in the left half, left from one in the right half.
      shown = {
        element,
        itemId: placed.item.id,
        placementMs: placed.placementMs,
        extendsLeft: placed.placementMs - range.startMs > range.durationMs / 2,
        listeners: listenForClosing(),
      };
      position(range);
    },
    close,
    position,
    reanchor(placedItemWithId, range) {
      if (!shown) return;
      const placed = placedItemWithId(shown.itemId);
      if (!placed) {
        close();
        return;
      }
      shown.placementMs = placed.placementMs;
      placeVertically(shown.element, placed.element);
      position(range);
    },
    ownsClick(pressedNode, event) {
      if (!shown) return false;
      const { element } = shown;
      return (
        element.contains(pressedNode) ||
        (event.target instanceof Node && element.contains(event.target))
      );
    },
  };
}
