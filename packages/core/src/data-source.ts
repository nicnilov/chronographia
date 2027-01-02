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
  /**
   * The Tag key the Timeline groups its Threads by, such as "manufacturer", or undefined when
   * its Threads are undivided. The response's Section list gives that key's values.
   */
  readonly groupBy: string | undefined;
  /** Aborted when the Timeline no longer needs the response, such as when it is destroyed. */
  readonly signal: AbortSignal;
}

/**
 * A division of a Thread grouped by a Tag key, holding the Items that have one value for that
 * key. It is an object so that later additions reach existing Data Sources without reshaping
 * the Section list.
 */
export interface Section {
  /** The Tag value the Section holds the Items of, such as "Supermarine". It is also its label. */
  readonly value: string;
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
  /**
   * The Thread's complete Section list, for the request's `groupBy` key: one Section per value
   * that key has among all the Thread's Items, not only those in the window, in the order they
   * are shown. It is the same in every response for the Thread, so Sections never appear or
   * disappear as the viewer pans, and every one is shown, even where it has no Items in view.
   * Empty when the request has no `groupBy`.
   */
  readonly sections: readonly Section[];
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
}
