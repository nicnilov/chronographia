import type { DataSource, ThreadWindow } from "@chronographia/core";
// Type-only, so nothing from the dev server reaches the browser bundle.
import type { SampleItemData, SampleMilestoneKind } from "@chronographia/dev-server";

export interface DevServerDataSourceOptions {
  /** Where the dev server is reached, such as "/api". */
  readonly baseUrl: string;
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
  function url(path: string): string {
    const query = new URLSearchParams();
    if (options.latency !== undefined) query.set("latency", options.latency);
    if (options.lineage !== undefined) {
      query.set("lineage", options.lineage.rootId);
      for (const kind of options.lineage.relationKinds) query.append("lineageRelation", kind);
    }
    const search = query.toString();
    return `${options.baseUrl}${path}${search === "" ? "" : `?${search}`}`;
  }

  return {
    async loadThread({ signal }): Promise<ThreadWindow<SampleMilestoneKind, SampleItemData>> {
      // The dev server answers windowed queries (see its README), but this adapter does not
      // send the window yet, so every request gets the whole Main View (every Lineage Root), or
      // the whole Lineage. The /items body is exactly a ThreadWindow.
      return (await getJson(url("/items"), { signal })) as ThreadWindow<
        SampleMilestoneKind,
        SampleItemData
      >;
    },
  };
}
