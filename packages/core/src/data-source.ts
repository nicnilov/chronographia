import type { Item } from "./item.ts";

/** A stretch of time on the Timeline, from `start` up to `end`. */
export interface TimeRange {
  readonly start: Date;
  readonly end: Date;
}

/**
 * Which Items a Thread shows. Only the Main View exists so far, which shows the Lineage Roots
 * (Items with `root: true`) and no other Items; Lineage Threads will be added as further kinds.
 */
export interface ThreadSelection {
  readonly kind: "main-view";
}

/** What the Timeline asks a Data Source for when it loads a Thread. */
export interface ThreadRequest {
  readonly thread: ThreadSelection;
  /**
   * The stretch of time whose Items are wanted: those placed from its `start`, included, up to
   * its `end`, excluded. The Timeline asks window by window as the viewer pans and zooms, for
   * the stretches of the visible range it has not asked for yet, so windows it asks for never
   * overlap. A window can reach past the visible range, but never past the Timeline's time
   * bounds.
   */
  readonly window: TimeRange;
  /** Aborted when the Timeline no longer needs the response, such as when it is destroyed. */
  readonly signal: AbortSignal;
}

/**
 * A Data Source's answer to a ThreadRequest. `Kind` is the union of the Milestone kinds declared
 * on the Timeline, and `Data` the type of the host's own keys on an Item.
 */
export interface ThreadWindow<Kind extends string = string, Data = unknown> {
  /**
   * The Thread's Items within the window. The Timeline draws them beside those already drawn;
   * an Item it has already drawn, by id, such as a Lineage Root that comes with every window, is
   * drawn once.
   */
  readonly items: readonly Item<Kind, Data>[];
}

/** What the Timeline asks a Data Source for when a Card opens. */
export interface ItemDetailsRequest {
  /** The id of the Item whose Card opened, as the Data Source gave it. */
  readonly itemId: string;
  /**
   * Aborted when the Timeline no longer needs the response: when the Card closes, switches to
   * another Item, or the Timeline is destroyed. A response that arrives afterwards is ignored.
   */
  readonly signal: AbortSignal;
}

/** One of the extra images in an Item's Item Details. */
export interface ItemDetailsImage {
  readonly url: string;
  /** What the image shows, also given as its text alternative. */
  readonly caption: string;
}

/**
 * The extended content of an Item, which is not part of the loaded Item: the Timeline asks for it
 * only when the Item's Card opens.
 */
export interface ItemDetails {
  /** The Item's long description, as plain text. */
  readonly longDescription: string;
  /** Extra images of the Item, beyond its `imageUrl`, in the order to show them. */
  readonly images: readonly ItemDetailsImage[];
}

/**
 * What the host page provides to answer the Timeline's requests for data. The Timeline calls
 * it; the host decides how to fetch (HTTP, static files, in-memory data, ...).
 *
 * `Kind` is the union of the Milestone kinds declared on the Timeline, and `Data` the type of the
 * host's own keys, which its Items carry under `data` (ADR-0005). The Items it serves are assumed
 * valid (ADR-0003).
 */
export interface DataSource<Kind extends string = string, Data = unknown> {
  /**
   * Loads a Thread's Items within a time window. The Timeline stays interactive while a request
   * is pending, and may have several pending at once.
   */
  loadThread(request: ThreadRequest): Promise<ThreadWindow<Kind, Data>>;
  /**
   * Loads one Item's Item Details, once each time its Card opens. The Card shows the Item's
   * loaded data meanwhile, and fills the Item Details in when they arrive. A rejection is shown
   * in the Card as a failed load.
   */
  loadItemDetails(request: ItemDetailsRequest): Promise<ItemDetails>;
}
