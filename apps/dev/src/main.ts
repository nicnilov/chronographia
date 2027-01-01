import { createTimeline, type DataSource } from "@chronographia/core";
// Relative imports use ".ts": Vite bundles these files directly (bundler resolution), with no tsc emit.
import { createDevServerDataSource, getJson } from "./dev-server-data-source.ts";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

// The page's own ?latency= is passed on to the dev server as is, so loading can be watched.
const pageParams = new URLSearchParams(location.search);
const latency = pageParams.get("latency") ?? undefined;
// The page's own ?lineage= shows that Lineage only, worked out by the dev server along
// variant-of Relations.
const lineageRootId = pageParams.get("lineage") ?? undefined;
const baseUrl = "/api";
const relationKinds = ["variant-of"];

const unreachable = "unreachable (start it with `pnpm dev:server`)";

const statusElement = requireElement("dev-server-status");
getJson(`${baseUrl}/health`)
  .then((body) => {
    statusElement.textContent = (body as { status: string }).status;
  })
  .catch(() => {
    statusElement.textContent = unreachable;
  });

// Reports on the page how each load went, around the dev server's Data Source.
const itemsStatusElement = requireElement("items-status");
const devServerDataSource = createDevServerDataSource({
  baseUrl,
  latency,
  lineage: lineageRootId === undefined ? undefined : { rootId: lineageRootId, relationKinds },
});
const dataSource: DataSource = {
  async loadThread(request) {
    const startedAt = performance.now();
    try {
      const threadWindow = await devServerDataSource.loadThread(request);
      const elapsedMs = Math.round(performance.now() - startedAt);
      const count = threadWindow.items.length;
      itemsStatusElement.textContent = `Loaded ${count} Items in ${elapsedMs} ms.`;
      return threadWindow;
    } catch (error) {
      itemsStatusElement.textContent = `Could not load Items: dev server ${unreachable}`;
      throw error;
    }
  },
};

createTimeline({
  container: requireElement("timeline"),
  dataSource,
  // Items are placed by development start, or by first flight when that is missing. An Item
  // with neither is not drawn.
  placementMilestones: ["development-start", "first-flight"],
  visibleRange: {
    start: new Date("1930-01-01T00:00:00Z"),
    end: new Date("1975-01-01T00:00:00Z"),
  },
  // As far as the calendar Time Model's axis goes, so every step can be checked by eye: in to
  // ten milliseconds across, where the axis marks single milliseconds, and out to the whole of
  // what JS Date can hold, 8.64e15 ms either side of 1970 (about 548,000 years). Fully zoomed
  // out, the axis marks every 50,000 years, or every 100,000 on an axis narrower than about
  // 640 px.
  zoomBounds: { minDurationMs: 10, maxDurationMs: 2 * 8.64e15 },
});
