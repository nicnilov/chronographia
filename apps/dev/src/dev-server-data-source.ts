import type { DataSource, ThreadWindow } from "@chronographia/core";

export interface DevServerDataSourceOptions {
  /** Where the dev server is reached, such as "/api". */
  readonly baseUrl: string;
  /** Artificial latency the dev server adds to each response, in milliseconds. */
  readonly latencyMs?: number;
}

/**
 * A Data Source backed by the dev server over HTTP. It is also the first example of how a
 * host page connects its own backend to a Timeline.
 */
export function createDevServerDataSource(options: DevServerDataSourceOptions): DataSource {
  function url(path: string): string {
    const query =
      options.latencyMs === undefined ? "" : `?latency=${encodeURIComponent(options.latencyMs)}`;
    return `${options.baseUrl}${path}${query}`;
  }

  return {
    async loadThread({ signal }): Promise<ThreadWindow> {
      // The dev server has no windowed queries yet, so every request gets all Items and the
      // requested Thread and window are not sent.
      const response = await fetch(url("/items"), { signal });
      if (!response.ok) throw new Error(`GET /items failed with ${response.status}`);
      // The dev server's /items body is exactly a ThreadWindow.
      return (await response.json()) as ThreadWindow;
    },
  };
}
