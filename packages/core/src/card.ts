import type { ItemDetails } from "./data-source.ts";
import type { Item } from "./item.ts";
import type { PlacedItem } from "./placement.ts";
import { percentAt, percentBeforeEnd, type VisibleRange } from "./visible-range.ts";

/**
 * Where an open Card's Item Details are: still `loading` from the Data Source, `loaded`, or
 * `failed`, with the Data Source's rejection reason.
 */
export type CardItemDetails =
  | { readonly status: "loading" }
  | { readonly status: "loaded"; readonly details: ItemDetails }
  | { readonly status: "failed"; readonly error: unknown };

/**
 * What a Card renderer is given to draw a Card's content. It is an object so that later
 * additions reach existing renderers without breaking them. `Kind` is the union of the Milestone
 * kinds declared on the Timeline, and `Data` the type of the host's own keys on an Item.
 */
export interface CardRenderInput<Kind extends string = string, Data = unknown> {
  /** The Item the Card shows, with the host's own keys under `data` as the Data Source gave them. */
  readonly item: Item<Kind, Data>;
  /**
   * The Item's Item Details. A Card opens with them `loading`, and is rendered again once they
   * are `loaded` or have `failed`.
   */
  readonly itemDetails: CardItemDetails;
}

/**
 * Draws a Card's content, returning the DOM to show inside it; a `DocumentFragment` shows several
 * nodes. The library keeps the popup around it (opening, closing, placement and the close
 * control). It may be called again for the same open Card whenever what it is given changes, and
 * each call's result replaces the last, so it should return new nodes every time.
 */
export type CardRenderer<Kind extends string = string, Data = unknown> = (
  card: CardRenderInput<Kind, Data>,
) => Node;

/**
 * The default Card renderer: the Item's image, title and short description, then its Item
 * Details: a loading note until they arrive, then its long description and extra images, or a
 * note that they could not be loaded.
 */
function defaultCardContent({ item, itemDetails }: CardRenderInput, ownerDocument: Document): Node {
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

  const content = ownerDocument.createDocumentFragment();
  content.append(image, title, description, defaultItemDetails(itemDetails, ownerDocument));
  return content;
}

/** The default Card renderer's Item Details, in whichever state they are. */
function defaultItemDetails(itemDetails: CardItemDetails, ownerDocument: Document): Node {
  const element = ownerDocument.createElement("div");
  element.className = "chronographia-card-details";
  if (itemDetails.status === "loading") {
    element.setAttribute("aria-busy", "true");
    element.classList.add("chronographia-card-details-loading");
    element.textContent = "Loading details\u2026";
  } else if (itemDetails.status === "failed") {
    element.classList.add("chronographia-card-details-failed");
    element.textContent = "The details could not be loaded.";
  } else {
    const longDescription = ownerDocument.createElement("p");
    longDescription.className = "chronographia-card-long-description";
    longDescription.textContent = itemDetails.details.longDescription;
    element.append(longDescription);
    for (const { url, caption } of itemDetails.details.images) {
      const image = ownerDocument.createElement("img");
      image.className = "chronographia-card-details-image";
      image.src = url;
      image.alt = caption;
      element.append(image);
    }
  }
  return element;
}

/**
 * Keeps a wheel over `card` to the Card: it scrolls the Card's content, or a part of it that
 * scrolls on its own, and never zooms the Timeline. Once nothing under the pointer can scroll
 * further that way, the wheel does nothing at all, so the page does not scroll instead.
 */
function keepWheelInside(card: HTMLElement): void {
  // Chrome lets a wheel gesture's later events go uncancelable once its first one goes
  // unprevented, so preventDefault alone cannot stop the page scrolling when the Card reaches
  // its end partway through a gesture. This keeps that scroll from chaining past the Card.
  card.style.overscrollBehavior = "contain";
  card.addEventListener(
    "wheel",
    (event) => {
      event.stopPropagation();
      if (!canScrollForWheel(card, event)) event.preventDefault();
    },
    // Not passive, so preventDefault can stop the page scrolling.
    { passive: false },
  );
}

/**
 * Whether anything from the wheel's target up to `card` can still scroll the way the wheel
 * turns. It walks the event's composed path, so a scroller inside a shadow root in the host's
 * Card content counts too.
 */
function canScrollForWheel(card: HTMLElement, event: WheelEvent): boolean {
  for (const node of event.composedPath()) {
    if (!(node instanceof Element)) continue;
    const style = getComputedStyle(node);
    if (event.deltaY !== 0 && overflowScrolls(style.overflowY)) {
      const roomPx =
        event.deltaY < 0 ? node.scrollTop : node.scrollHeight - node.clientHeight - node.scrollTop;
      if (roomPx >= 1) return true;
    }
    if (event.deltaX !== 0 && overflowScrolls(style.overflowX)) {
      // Right to left, scrollLeft runs from 0 at the start down to minus the overflow.
      const overflowPx = node.scrollWidth - node.clientWidth;
      const fromStartPx = style.direction === "rtl" ? -node.scrollLeft : node.scrollLeft;
      const towardsStart = event.deltaX < 0 === (style.direction !== "rtl");
      const roomPx = towardsStart ? fromStartPx : overflowPx - fromStartPx;
      if (roomPx >= 1) return true;
    }
    if (node === card) break;
  }
  return false;
}

/** Whether an element with this computed overflow lets the viewer scroll it. */
function overflowScrolls(overflow: string): boolean {
  return overflow === "auto" || overflow === "scroll" || overflow === "overlay";
}

/**
 * The Timeline's one Card: a popup showing an Item, placed beside it within `root`. Opening
 * it for another Item replaces what it showed. It closes through its close control, on
 * Escape, and on a click outside `root`; `root` decides what its other clicks do. `Kind` is the
 * union of the Milestone kinds declared on the Timeline, and `Data` the type of the host's own keys
 * on an Item.
 */
export interface CardPopup<Kind extends string = string, Data = unknown> {
  /** Shows the Card for `placed`'s Item, replacing any Card already open. */
  open(placed: PlacedItem<Kind, Data>, range: VisibleRange): void;
  /** Closes the Card, if one is open. */
  close(): void;
  /** Moves an open Card to where its Item sits across the visible range. */
  position(range: VisibleRange): void;
  /**
   * Moves an open Card to its Item among newly drawn Items, found by id with
   * `placedItemWithId`, or closes it when its Item is no longer drawn.
   */
  reanchor(
    placedItemWithId: (id: string) => PlacedItem<Kind, Data> | undefined,
    range: VisibleRange,
  ): void;
  /**
   * Whether a click on `root` belongs to the open Card: one pressed on `pressedNode` that
   * starts or ends inside the Card. The Card handles such clicks itself.
   */
  ownsClick(pressedNode: Node, event: MouseEvent): boolean;
}

/**
 * Creates the Timeline's Card within `root`. Its content is drawn by `renderCard`, or by the
 * default Card renderer when there is none. Each time it opens, it asks `loadItemDetails` for its
 * Item's Item Details, and draws its content again when they arrive, unless it has closed or
 * switched to another Item by then; `signal` is aborted once the response is no longer wanted.
 */
export function createCardPopup<Kind extends string, Data>(
  root: HTMLElement,
  loadItemDetails: (itemId: string, signal: AbortSignal) => Promise<ItemDetails>,
  renderCard?: CardRenderer<Kind, Data>,
): CardPopup<Kind, Data> {
  const ownerDocument = root.ownerDocument;
  const render: CardRenderer<Kind, Data> =
    renderCard ?? ((card) => defaultCardContent(card, ownerDocument));

  let shown:
    | {
        readonly element: HTMLElement;
        readonly itemId: string;
        placementMs: number;
        /** Whether the Card extends left from its Item, ending at its place in time. */
        readonly extendsLeft: boolean;
        /**
         * Aborted when the Card closes or switches to another Item: it removes the listeners the
         * open Card added to the document, and aborts its request for Item Details, if pending.
         */
        readonly openLifetime: AbortController;
      }
    | undefined;

  function close(): void {
    shown?.openLifetime.abort();
    shown?.element.remove();
    shown = undefined;
  }

  /** Closes the Card on Escape and on a click outside `root`, until `signal` is aborted. */
  function listenForClosing(signal: AbortSignal): void {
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

      const { item } = placed;
      const content = ownerDocument.createElement("div");
      content.className = "chronographia-card-content";
      content.append(render({ item, itemDetails: { status: "loading" } }));
      element.append(closeControl(), content);
      // Pressing inside the Card, to select its text, does not start a pan of the Timeline.
      element.addEventListener("pointerdown", (event) => event.stopPropagation());
      keepWheelInside(element);

      root.append(element);
      placeVertically(element, placed.element);
      const openLifetime = new AbortController();
      const { signal } = openLifetime;
      listenForClosing(signal);
      // The horizontal side is chosen once, as the Card opens, so it does not jump while the
      // Timeline pans: right from an Item in the left half, left from one in the right half.
      shown = {
        element,
        itemId: item.id,
        placementMs: placed.placementMs,
        extendsLeft: placed.placementMs - range.startMs > range.durationMs / 2,
        openLifetime,
      };
      position(range);

      // Closing the Card, or opening it for another Item, aborts `openLifetime`, so a late
      // answer is dropped rather than drawn into a Card it no longer belongs to.
      function renderDetails(itemDetails: CardItemDetails): void {
        if (signal.aborted) return;
        content.replaceChildren(render({ item, itemDetails }));
      }
      // A `loadItemDetails` that throws rather than rejecting shows as a failed load, and so
      // does a renderer that throws while drawing the loaded Item Details. Should it throw
      // while drawing the failed state too, the Card is left without content rather than
      // showing the loading note for good.
      new Promise<ItemDetails>((resolve) => resolve(loadItemDetails(item.id, signal)))
        .then((details) => renderDetails({ status: "loaded", details }))
        .catch((error: unknown) => renderDetails({ status: "failed", error }))
        .catch(() => content.replaceChildren());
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
