import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import {
  type Item,
  placementTime,
  type Section,
  type Tags,
  type ThreadWindow,
  type TimeRange,
} from "@chronographia/core";
// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import {
  type Dataset,
  type ItemToInsert,
  type DatasetRelation,
  type SampleItemData,
  type SampleMilestoneKind,
  itemWithSlug,
  sampleDataset,
} from "./sample-dataset.ts";

export type { Dataset, ItemToInsert, DatasetRelation, SampleItemData, SampleMilestoneKind };

export interface DevServerOptions {
  /**
   * Artificial latency added before every response, in milliseconds. Defaults to 0.
   * A request's `latency` query parameter overrides it for that request.
   */
  latencyMs?: number;
  /**
   * The Items served, in dataset order, and the Relations between them, which Lineages are worked
   * out from. Defaults to the sample aviation dataset. It is served unchecked (ADR-0003) and as
   * stored: `root` is never filled in per request (ADR-0004).
   */
  dataset?: Dataset;
  /**
   * Called with a line for each request answered, giving its method, its URL with the query
   * decoded, such as the window it asks for, and the response status. Defaults to logging
   * nothing; the dev server's `main.ts` prints each line, so windowed loading can be watched.
   */
  log?: (line: string) => void;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

/**
 * Reads a latency in milliseconds from text, as given by LATENCY_MS or a `latency` query
 * parameter. Returns undefined when it is absent, not a number, or negative.
 */
export function parseLatency(value: string | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  const latencyMs = Number(value);
  return Number.isFinite(latencyMs) && latencyMs >= 0 ? latencyMs : undefined;
}

/** A request for the Items placed within a window. */
interface WindowQuery {
  /** Included at its start, excluded at its end. */
  readonly window: TimeRange;
  /** The Milestone kinds declared on the Timeline, in placement priority order. */
  readonly milestoneKinds: readonly string[];
}

/** Why a query was rejected. */
interface InvalidQuery {
  readonly error: string;
}

/**
 * Reads a window bound. A calendar date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`) is read as the start
 * of that day UTC, just as the Timeline reads a Milestone's date, so a window and the Items in it
 * agree.
 */
function parseBound(value: string): Date | undefined {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms) : undefined;
}

/**
 * Reads a windowed query from `from`, `to` and repeated `milestoneKind` parameters. Returns
 * undefined when the request names no window, so the whole Thread is served, and an
 * InvalidQuery when the window or the Milestone kinds are missing or invalid.
 */
function parseWindowQuery(searchParams: URLSearchParams): WindowQuery | InvalidQuery | undefined {
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (from === null && to === null) return undefined;
  if (from === null || to === null) return { error: "a window needs both from and to" };
  const start = parseBound(from);
  const end = parseBound(to);
  if (start === undefined || end === undefined) {
    return { error: "from and to must be dates that can be read" };
  }
  if (end < start) return { error: "from must not be after to" };
  const milestoneKinds = searchParams.getAll("milestoneKind");
  if (milestoneKinds.length === 0) {
    return {
      error:
        "a window needs at least one milestoneKind parameter, such as milestoneKind=first-flight",
    };
  }
  return { window: { start, end }, milestoneKinds };
}

/** The Items whose Placement Milestone falls within the window, in dataset order. */
function itemsWithin(items: readonly Item[], { window, milestoneKinds }: WindowQuery): Item[] {
  const startMs = window.start.getTime();
  const endMs = window.end.getTime();
  return items.filter((item) => {
    // Placed by the core package's own rules, so the server and the Timeline agree.
    const placementMs = placementTime(item, milestoneKinds);
    return placementMs !== undefined && placementMs >= startMs && placementMs < endMs;
  });
}

/** A request for one Lineage. */
interface LineageQuery {
  /** The id of the Lineage Root, never its slug. */
  readonly rootId: string;
  /** The Relation kinds the Timeline treats as Lineage Relations. */
  readonly lineageRelationKinds: readonly string[];
}

/**
 * Reads a Lineage query from `lineage` and repeated `lineageRelation` parameters. Returns
 * undefined when the request names no Lineage, so the Thread is the whole dataset.
 */
function parseLineageQuery(searchParams: URLSearchParams): LineageQuery | InvalidQuery | undefined {
  const rootId = searchParams.get("lineage");
  if (rootId === null) return undefined;
  const lineageRelationKinds = searchParams.getAll("lineageRelation");
  if (lineageRelationKinds.length === 0) {
    return {
      error:
        "a Lineage request needs at least one lineageRelation parameter, such as lineageRelation=variant-of",
    };
  }
  return { rootId, lineageRelationKinds };
}

/**
 * Whether an Item is a Lineage Root, as its stored `root` says. A missing `root` is not read as
 * true: the dataset writes it out where each Item is added (ADR-0004).
 */
function isLineageRoot(item: Item): boolean {
  return item.root === true;
}

/**
 * The ids of the Items in the Lineage: its Root and everything reachable from it along Lineage
 * Relations, from the Item a Relation points to (`to`) to the one it points from (`from`). Other
 * Lineage Roots reached are included, but the traversal doesn't continue past them. Each Item is
 * visited once, so shared members and cycles are harmless.
 *
 * Lineage Relation kinds are treated as directed, whatever direction the dataset declares for
 * them: the traversal never goes from a Relation's `from` to its `to`.
 */
function lineageOf(
  itemsById: ReadonlyMap<string, Item>,
  relations: readonly DatasetRelation[],
  { rootId, lineageRelationKinds }: LineageQuery,
): Set<string> {
  const kinds = new Set(lineageRelationKinds);
  const membersOf = new Map<string, Item[]>();
  for (const relation of relations) {
    const member = itemsById.get(relation.from);
    if (!kinds.has(relation.kind) || member === undefined) continue;
    const members = membersOf.get(relation.to) ?? [];
    members.push(member);
    membersOf.set(relation.to, members);
  }

  const lineage = new Set([rootId]);
  const toVisit = [rootId];
  for (let id = toVisit.pop(); id !== undefined; id = toVisit.pop()) {
    for (const member of membersOf.get(id) ?? []) {
      if (lineage.has(member.id)) continue;
      lineage.add(member.id);
      // Reached another Lineage Root: it belongs to this Lineage, but its members don't.
      if (!isLineageRoot(member)) toVisit.push(member.id);
    }
  }
  return lineage;
}

/**
 * The Thread's complete Section list for the Tag key `groupBy`: one Section per value the key has
 * among all the Thread's Items, whatever the window, so it is the same in every response for the
 * Thread. Sections are in alphabetical order, the dev server's choice. Without a key, there are no
 * Sections.
 */
function sectionList(thread: readonly Item[], groupBy: string | null): Section[] {
  if (groupBy === null) return [];
  const values = new Set<string>();
  for (const item of thread) {
    // The dataset is served unchecked (ADR-0003), so an Item may lack `tags`.
    const tags: Tags | undefined = item.tags;
    if (tags === undefined || !Object.hasOwn(tags, groupBy)) continue;
    for (const value of tags[groupBy] ?? []) values.add(value);
  }
  return [...values].sort((a, b) => a.localeCompare(b, "en")).map((value) => ({ value }));
}

/** What `/items` answers with: the Items served, or why the request failed. */
type ItemsResult =
  | { readonly items: readonly Item[]; readonly sections: readonly Section[] }
  | (InvalidQuery & { status: number });

/**
 * The Items of a Thread: a whole Lineage, or without one the Main View, which is every Lineage
 * Root, narrowed to a window if given. A Lineage's Root is always served, wherever it is placed.
 */
function threadItems(dataset: Dataset, searchParams: URLSearchParams): ItemsResult {
  const windowQuery = parseWindowQuery(searchParams);
  if (windowQuery !== undefined && "error" in windowQuery) {
    return { status: 400, error: windowQuery.error };
  }
  const lineageQuery = parseLineageQuery(searchParams);
  if (lineageQuery !== undefined && "error" in lineageQuery) {
    return { status: 400, error: lineageQuery.error };
  }

  // Without a Lineage, the Thread is the Main View: each Lineage appears once, as its Root.
  let thread = dataset.items.filter(isLineageRoot);
  let rootItem: Item | undefined;
  if (lineageQuery !== undefined) {
    const itemsById = new Map(dataset.items.map((item) => [item.id, item]));
    rootItem = itemsById.get(lineageQuery.rootId);
    if (rootItem === undefined) return { status: 404, error: `no Item "${lineageQuery.rootId}"` };
    if (!isLineageRoot(rootItem)) {
      return { status: 400, error: `"${lineageQuery.rootId}" is not a Lineage Root` };
    }
    const ids = lineageOf(itemsById, dataset.relations, lineageQuery);
    thread = dataset.items.filter((item) => ids.has(item.id));
  }

  // Every response carries the whole Thread's Section list, for the `groupBy` key if given.
  const sections = sectionList(thread, searchParams.get("groupBy"));
  // Without a window, the whole Thread is served.
  if (windowQuery === undefined) return { items: thread, sections };
  const itemsInWindow = new Set(itemsWithin(thread, windowQuery));
  return {
    items: thread.filter((item) => itemsInWindow.has(item) || item === rootItem),
    sections,
  };
}

function route(
  dataset: Dataset,
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  searchParams: URLSearchParams,
): void {
  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  const slugPrefix = "/items/by-slug/";
  if (request.method === "GET" && pathname.startsWith(slugPrefix)) {
    // The dev page's URLs name Items by slug. It turns a slug into an id here, so every Data
    // Source request carries ids.
    let slug: string;
    try {
      slug = decodeURIComponent(pathname.slice(slugPrefix.length));
    } catch {
      sendJson(response, 400, { error: "the slug is not a valid URL-encoded name" });
      return;
    }
    const item = itemWithSlug(dataset.items, slug);
    if (item === undefined) sendJson(response, 404, { error: `no Item with slug "${slug}"` });
    else sendJson(response, 200, item);
    return;
  }

  if (request.method === "GET" && pathname === "/items") {
    const result = threadItems(dataset, searchParams);
    if ("error" in result) {
      sendJson(response, result.status, { error: result.error });
      return;
    }
    // The body is exactly the ThreadWindow a Data Source answers with.
    const body: ThreadWindow = { items: result.items, sections: result.sections };
    sendJson(response, 200, body);
    return;
  }

  sendJson(response, 404, { error: "not found" });
}

/** A request URL with its escapes decoded, for the log, or as sent when it can't be decoded. */
function readableUrl(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

export function createDevServer(options: DevServerOptions = {}) {
  const latencyMs = options.latencyMs ?? 0;
  const dataset = options.dataset ?? sampleDataset;

  return createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    const requestLatencyMs = parseLatency(searchParams.get("latency")) ?? latencyMs;

    if (requestLatencyMs > 0) await delay(requestLatencyMs);
    route(dataset, request, response, pathname, searchParams);
    options.log?.(`${request.method} ${readableUrl(request.url ?? "/")} -> ${response.statusCode}`);
  });
}
