import { createTimeline, type DataSource, type Item } from "@chronographia/core";
import type { SampleItemData, SampleMilestoneKind } from "@chronographia/dev-server";
// Relative imports use ".ts": Vite bundles these files directly (bundler resolution), with no tsc emit.
import { createDevServerDataSource, getJson } from "./dev-server-data-source.ts";
import { hostCardRenderer } from "./host-card.ts";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

// The page's own ?latency= is passed on to the dev server as is, so loading can be watched.
const pageParams = new URLSearchParams(location.search);
const latency = pageParams.get("latency") ?? undefined;
// The page's own ?lineage= names a Lineage Root by its slug, such as "mig-21", and shows that
// Lineage only, worked out by the dev server along variant-of Relations. The slug is turned into
// the Root's id here, at the page's URL boundary: the Data Source's requests carry ids, and the
// library knows nothing of slugs.
const lineageRootSlug = pageParams.get("lineage") ?? undefined;
// The page's own ?card=default shows the library's default Card instead of the page's own.
const useDefaultCard = pageParams.get("card") === "default";
// The Tag key the Timeline groups its Threads by: manufacturer unless the page's own ?groupBy=
// names another, such as "role", or is empty, which leaves the Threads undivided.
const groupByParam = pageParams.get("groupBy") ?? "manufacturer";
const groupBy = groupByParam === "" ? undefined : groupByParam;
const baseUrl = "/api";
const relationKinds = ["variant-of"];
// Every Milestone kind the sample dataset uses, in placement priority order. The typecheck keeps
// this list and the dev server's in step: `satisfies` rejects a kind the dataset lacks, and
// `createTimeline` rejects a Data Source serving a kind not declared here.
const milestoneKinds = [
  "development-start",
  "first-flight",
  "service-entry",
  "retired",
] as const satisfies readonly SampleMilestoneKind[];

const unreachable = "unreachable (start it with `pnpm dev:server`)";

const statusElement = requireElement("dev-server-status");
getJson(`${baseUrl}/health`)
  .then((body) => {
    statusElement.textContent = (body as { status: string }).status;
  })
  .catch(() => {
    statusElement.textContent = unreachable;
  });

const itemsStatusElement = requireElement("items-status");

/** The id of the sample Item with the given slug, looked up on the dev server. */
async function idOfSlug(slug: string): Promise<string> {
  const item = (await getJson(
    `${baseUrl}/items/by-slug/${encodeURIComponent(slug)}`,
  )) as Partial<Item>;
  if (typeof item.id !== "string") throw new Error(`no id for slug "${slug}"`);
  return item.id;
}

/** Mounts the Timeline, showing the Lineage whose Root has id `lineageRootId`, if given. */
function showTimeline(lineageRootId: string | undefined): void {
  // Reports on the page how many windows and Items have loaded so far, and the last failure,
  // around the dev server's Data Source. The Timeline loads window by window as the viewer pans
  // and zooms, several at once; the dev server's console logs each request.
  const devServerDataSource = createDevServerDataSource({
    baseUrl,
    milestoneKinds,
    latency,
    lineage: lineageRootId === undefined ? undefined : { rootId: lineageRootId, relationKinds },
  });
  let loadedWindows = 0;
  let loadedItems = 0;
  let lastFailure = "";
  function showLoadStatus(): void {
    const loaded = `Loaded ${loadedItems} Items in ${loadedWindows} windows.`;
    itemsStatusElement.textContent = lastFailure === "" ? loaded : `${loaded} ${lastFailure}`;
  }
  const dataSource: DataSource<SampleMilestoneKind, SampleItemData> = {
    async loadThread(request) {
      try {
        const threadWindow = await devServerDataSource.loadThread(request);
        loadedWindows++;
        loadedItems += threadWindow.items.length;
        showLoadStatus();
        return threadWindow;
      } catch (error) {
        const { start, end } = request.window;
        lastFailure = `Could not load ${start.toISOString()} to ${end.toISOString()}: dev server ${unreachable}`;
        showLoadStatus();
        throw error;
      }
    },
  };

  createTimeline({
    container: requireElement("timeline"),
    dataSource,
    milestoneKinds,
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
    ...(!useDefaultCard && { renderCard: hostCardRenderer(milestoneKinds) }),
    ...(groupBy !== undefined && { groupBy }),
  });
}

if (lineageRootSlug === undefined) {
  showTimeline(undefined);
} else {
  idOfSlug(lineageRootSlug).then(showTimeline, () => {
    itemsStatusElement.textContent = `Could not look up the Lineage Root "${lineageRootSlug}".`;
  });
}
