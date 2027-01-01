import type { Item } from "./item.ts";

/** A stretch of time on the Timeline, from `start` up to `end`. */
export interface TimeRange {
  readonly start: Date;
  readonly end: Date;
}

/**
 * Which Items a Thread shows. Only the Main View exists so far; Lineage Threads will be
 * added as further kinds.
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
 * on the Timeline.
 */
export interface ThreadWindow<Kind extends string = string> {
  readonly items: readonly Item<Kind>[];
}

/**
 * What the host page provides to answer the Timeline's requests for data. The Timeline calls
 * it; the host decides how to fetch (HTTP, static files, in-memory data, ...).
 *
 * `Kind` is the union of the Milestone kinds declared on the Timeline. The Items a Data Source
 * serves are assumed valid: each has at least one Milestone, all of declared kinds. The rule is
 * checked where the data is inserted, not by the Timeline or the Data Source (ADR-0003).
 */
export interface DataSource<Kind extends string = string> {
  /** Loads a Thread's Items within a time window. */
  loadThread(request: ThreadRequest): Promise<ThreadWindow<Kind>>;
}
