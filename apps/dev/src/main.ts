import { createTimeline, type DataSource } from "@chronographia/core";
// Relative imports use ".ts": Vite bundles these files directly (bundler resolution), with no tsc emit.
import { createDevServerDataSource } from "./dev-server-data-source.ts";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

// The page's own ?latency= is passed on to the dev server, so loading can be watched.
const latencyParam = new URLSearchParams(location.search).get("latency");
const latencyMs = latencyParam === null ? undefined : Number(latencyParam);
const baseUrl = "/api";

const unreachable = "unreachable (start it with `pnpm dev:server`)";

const statusElement = requireElement("dev-server-status");
fetch(`${baseUrl}/health`)
  .then(async (response) => {
    const body = (await response.json()) as { status: string };
    statusElement.textContent = body.status;
  })
  .catch(() => {
    statusElement.textContent = unreachable;
  });

// Reports on the page how each load went, around the dev server's Data Source.
const itemsStatusElement = requireElement("items-status");
const devServerDataSource = createDevServerDataSource(
  latencyMs === undefined ? { baseUrl } : { baseUrl, latencyMs },
);
const dataSource: DataSource = {
  async loadThread(request) {
    const startedAt = performance.now();
    try {
      const window = await devServerDataSource.loadThread(request);
      const elapsedMs = Math.round(performance.now() - startedAt);
      itemsStatusElement.textContent = `Loaded ${window.items.length} Items in ${elapsedMs} ms.`;
      return window;
    } catch (error) {
      itemsStatusElement.textContent = `Could not load Items: dev server ${unreachable}`;
      throw error;
    }
  },
};

createTimeline({
  container: requireElement("timeline"),
  dataSource,
  // Until Placement Milestone fallback (#5), only the first name is used, so an Item without
  // a first flight (the MiG-21bis) is not shown yet.
  placementMilestones: ["first-flight", "development-start"],
  visibleRange: {
    start: new Date("1930-01-01T00:00:00Z"),
    end: new Date("1975-01-01T00:00:00Z"),
  },
});
