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
  /** The stretch of time whose Items are wanted. */
  readonly window: TimeRange;
  /** Aborted when the Timeline no longer needs the response, such as when it is destroyed. */
  readonly signal: AbortSignal;
}

/**
 * A Data Source's answer to a ThreadRequest. `Kind` is the union of the Milestone kinds declared
 * on the Timeline, and `Data` the type of the host's own keys on an Item.
 */
export interface ThreadWindow<Kind extends string = string, Data = unknown> {
  readonly items: readonly Item<Kind, Data>[];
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
  /** Loads a Thread's Items within a time window. */
  loadThread(request: ThreadRequest): Promise<ThreadWindow<Kind, Data>>;
}
