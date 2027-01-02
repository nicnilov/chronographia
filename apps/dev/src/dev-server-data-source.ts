import type { DataSource, ItemDetails, ThreadWindow, TimeRange } from "@chronographia/core";
// Type-only, so nothing from the dev server reaches the browser bundle.
import type { SampleItemData, SampleMilestoneKind } from "@chronographia/dev-server";

export interface DevServerDataSourceOptions {
  /** Where the dev server is reached, such as "/api". */
  readonly baseUrl: string;
  /**
   * The Milestone kinds declared on the Timeline, in placement priority order, sent with each
   * request so the dev server places Items in windows by the Timeline's own rules.
   */
  readonly milestoneKinds: readonly SampleMilestoneKind[];
  /**
   * Artificial latency the dev server adds to each response, in milliseconds, as the text of
   * its `latency` query parameter. The dev server validates it.
   */
  readonly latency?: string | undefined;
  /**
   * A Lineage to request instead of the Main View: its Root's id, never its slug, and the
   * Relation kinds the Timeline treats as Lineage Relations, as the text of the dev server's
   * `lineage` and `lineageRelation` query parameters. A stand-in until the Timeline asks for
   * Lineage Threads itself; the dev server validates it.
   */
  readonly lineage?:
    | { readonly rootId: string; readonly relationKinds: readonly string[] }
    | undefined;
}

/** GETs a URL and reads its JSON body, failing on a non-2xx status. */
export async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`GET ${url} failed with ${response.status}`);
  return response.json();
}

/**
 * A Data Source backed by the dev server over HTTP, serving the sample dataset's Items. It is also
 * the first example of how a host page connects its own backend to a Timeline.
 *
 * Each Item carries its slug under `data`. Its Items are not checked here: the dev server's
 * dataset is checked when it is written (ADR-0003).
 */
export function createDevServerDataSource(
  options: DevServerDataSourceOptions,
): DataSource<SampleMilestoneKind, SampleItemData> {
  /** Asks the dev server, through `query`, for the artificial latency chosen, if any. */
  function setLatency(query: URLSearchParams): void {
    if (options.latency !== undefined) query.set("latency", options.latency);
  }

  /** The URL of the dev server's windowed query for the Thread's Items within `timeWindow`. */
  function itemsUrl(timeWindow: TimeRange): string {
    const query = new URLSearchParams();
    // ISO 8601 in UTC, which the dev server reads exactly, whatever its own time zone.
    query.set("from", timeWindow.start.toISOString());
    query.set("to", timeWindow.end.toISOString());
    for (const kind of options.milestoneKinds) query.append("milestoneKind", kind);
    setLatency(query);
    if (options.lineage !== undefined) {
      query.set("lineage", options.lineage.rootId);
      for (const kind of options.lineage.relationKinds) query.append("lineageRelation", kind);
    }
    return `${options.baseUrl}/items?${query}`;
  }

  /** The URL of the dev server's Item Details for the Item with id `itemId`. */
  function itemDetailsUrl(itemId: string): string {
    const query = new URLSearchParams();
    setLatency(query);
    const search = query.size === 0 ? "" : `?${query}`;
    return `${options.baseUrl}/item-details/${encodeURIComponent(itemId)}${search}`;
  }

  return {
    async loadThread({
      window: timeWindow,
      signal,
    }): Promise<ThreadWindow<SampleMilestoneKind, SampleItemData>> {
      // The dev server answers the Main View's Items, or the Lineage's, within the window (a
      // Lineage's Root with every window). The /items body is exactly a ThreadWindow.
      return (await getJson(itemsUrl(timeWindow), { signal })) as ThreadWindow<
        SampleMilestoneKind,
        SampleItemData
      >;
    },
    async loadItemDetails({ itemId, signal }): Promise<ItemDetails> {
      // The /item-details body is exactly an ItemDetails.
      return (await getJson(itemDetailsUrl(itemId), { signal })) as ItemDetails;
    },
  };
}
