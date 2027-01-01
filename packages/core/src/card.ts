import type { Item } from "./item.ts";
import { percentAt, type VisibleRange } from "./visible-range.ts";

/** The default Card renderer: the Item's image, title and short description. */
function defaultCardContent(item: Item): Node[] {
  const image = document.createElement("img");
  image.className = "chronographia-card-image";
  image.src = item.imageUrl;
  // The title is shown alongside, so the image is decorative.
  image.alt = "";

  const title = document.createElement("div");
  title.className = "chronographia-card-title";
  title.textContent = item.title;

  const description = document.createElement("p");
  description.className = "chronographia-card-description";
  description.textContent = item.description;

  return [image, title, description];
}

/** The Item a Card is open for, and where it sits. */
export interface CardAnchor {
  readonly item: Item;
  /** The time the Item is placed at, which the Card follows as the Timeline pans and zooms. */
  readonly placementMs: number;
  /** The Item's drawn element, which the Card opens beside. */
  readonly element: HTMLElement;
}

/**
 * The Timeline's one Card: a popup showing an Item, placed beside it within `root`. Opening
 * it for another Item replaces what it showed. It closes through its close control, on
 * Escape, and on a click outside `root`; `root` decides what its own clicks do.
 */
export interface CardPopup {
  /** Shows the Card for `anchor`'s Item, replacing any Card already open. */
  open(anchor: CardAnchor, range: VisibleRange): void;
  /** Closes the Card, if one is open. */
  close(): void;
  /** Moves an open Card to where its Item sits across the visible range. */
  position(range: VisibleRange): void;
  /** Whether `node` is part of the open Card. */
  contains(node: Node): boolean;
}

export function createCardPopup(root: HTMLElement): CardPopup {
  let open:
    | {
        readonly element: HTMLElement;
        readonly placementMs: number;
        /** Removes the listeners the open Card added to the document. */
        readonly listeners: AbortController;
      }
    | undefined;

  function close(): void {
    open?.listeners.abort();
    open?.element.remove();
    open = undefined;
  }

  /** Closes the Card on Escape and on a click outside `root`, until it closes. */
  function listenForClosing(): AbortController {
    const listeners = new AbortController();
    const { signal } = listeners;
    const document = root.ownerDocument;
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") close();
      },
      { signal },
    );
    document.addEventListener(
      "click",
      (event) => {
        if (!(event.target instanceof Node && root.contains(event.target))) close();
      },
      { signal },
    );
    return listeners;
  }

  /**
   * Opens the Card on the side of its Item that faces the middle of the Timeline, so it stays
   * in view: below an Item in the top half and above one in the bottom half, extending right
   * from an Item in the left half and left from one in the right half. The side is chosen
   * once, as it opens, so the Card does not jump while the Timeline pans.
   */
  function placeBeside(element: HTMLElement, anchor: CardAnchor, range: VisibleRange): void {
    const rootBox = root.getBoundingClientRect();
    const itemBox = anchor.element.getBoundingClientRect();
    const itemTopPx = itemBox.top - rootBox.top;
    const itemBottomPx = itemBox.bottom - rootBox.top;
    if (itemTopPx + itemBottomPx > rootBox.height) {
      element.style.bottom = `${rootBox.height - itemTopPx}px`;
    } else {
      element.style.top = `${itemBottomPx}px`;
    }
    if (anchor.placementMs - range.startMs > range.durationMs / 2) {
      element.style.transform = "translateX(-100%)";
    }
  }

  function closeControl(): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chronographia-card-close";
    button.setAttribute("aria-label", "Close");
    button.textContent = "\u00d7";
    button.addEventListener("click", close);
    return button;
  }

  return {
    open(anchor, range) {
      close();
      const element = document.createElement("div");
      element.className = "chronographia-card";
      element.setAttribute("role", "dialog");
      element.setAttribute("aria-label", anchor.item.title);
      element.dataset.itemId = anchor.item.id;
      element.style.position = "absolute";

      const content = document.createElement("div");
      content.className = "chronographia-card-content";
      content.append(...defaultCardContent(anchor.item));
      element.append(closeControl(), content);
      // Pressing inside the Card, to select its text, does not start a pan of the Timeline.
      element.addEventListener("pointerdown", (event) => event.stopPropagation());

      root.append(element);
      placeBeside(element, anchor, range);
      open = { element, placementMs: anchor.placementMs, listeners: listenForClosing() };
      this.position(range);
    },
    close,
    position(range) {
      if (open) open.element.style.left = percentAt(range, open.placementMs);
    },
    contains(node) {
      return open?.element.contains(node) ?? false;
    },
  };
}
