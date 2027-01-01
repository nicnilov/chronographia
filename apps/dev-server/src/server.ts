import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { type Item, placementTime, type ThreadWindow, type TimeRange } from "@chronographia/core";
// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import {
  type DatasetItem,
  type DatasetRelation,
  sampleItems,
  sampleRelations,
} from "./sample-dataset.ts";

export interface DevServerOptions {
  /**
   * Artificial latency added before every response, in milliseconds. Defaults to 0.
   * A request's `latency` query parameter overrides it for that request.
   */
  latencyMs?: number;
  /** The Items served, in dataset order. Defaults to the sample aviation dataset. */
  items?: readonly DatasetItem[];
  /** The Relations between them, which Lineages are worked out from. Defaults to the sample's. */
  relations?: readonly DatasetRelation[];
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
  /** The Timeline's Placement Milestone list, in order of preference. */
  readonly placementMilestones: readonly string[];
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
 * Reads a windowed query from `from`, `to` and repeated `placement` parameters. Returns
 * undefined when the request names no window, so the whole Thread is served, and an
 * InvalidQuery when the window or the Placement Milestone list is missing or invalid.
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
  const placementMilestones = searchParams.getAll("placement");
  if (placementMilestones.length === 0) {
    return { error: "a window needs at least one Placement Milestone name" };
  }
  return { window: { start, end }, placementMilestones };
}

/** The Items whose Placement Milestone falls within the window, in dataset order. */
function itemsWithin(items: readonly Item[], { window, placementMilestones }: WindowQuery): Item[] {
  const startMs = window.start.getTime();
  const endMs = window.end.getTime();
  return items.filter((item) => {
    // Placed by the core package's own rules, so the server and the Timeline agree.
    const placementMs = placementTime(item, placementMilestones);
    return placementMs !== undefined && placementMs >= startMs && placementMs < endMs;
  });
}

/** A request for one Lineage. */
interface LineageQuery {
  /** The id of the Lineage Root. */
  readonly root: string;
  /** The Relation kinds the Timeline treats as Lineage Relations. */
  readonly lineageRelationKinds: readonly string[];
}

/**
 * Reads a Lineage query from `lineage` and repeated `lineageRelation` parameters. Returns
 * undefined when the request names no Lineage, so the Thread is the whole dataset.
 */
function parseLineageQuery(searchParams: URLSearchParams): LineageQuery | InvalidQuery | undefined {
  const root = searchParams.get("lineage");
  if (root === null) return undefined;
  const lineageRelationKinds = searchParams.getAll("lineageRelation");
  if (lineageRelationKinds.length === 0) {
    return { error: "a Lineage needs at least one Lineage Relation kind" };
  }
  return { root, lineageRelationKinds };
}

/** An Item is a Lineage Root unless its data says it is only a member of another Lineage. */
function isLineageRoot(item: DatasetItem): boolean {
  return item.root !== false;
}

/**
 * The ids of the Items in the Lineage: its Root and everything reachable from it along Lineage
 * Relations, from the Item a Relation points to (`to`) to the one it points from (`from`). Other
 * Lineage Roots reached are included, but the traversal doesn't continue past them. Each Item is
 * visited once, so shared members and cycles are harmless.
 */
function lineageOf(
  itemsById: ReadonlyMap<string, DatasetItem>,
  relations: readonly DatasetRelation[],
  { root, lineageRelationKinds }: LineageQuery,
): Set<string> {
  const kinds = new Set(lineageRelationKinds);
  const membersOf = new Map<string, DatasetItem[]>();
  for (const relation of relations) {
    const member = itemsById.get(relation.from);
    if (!kinds.has(relation.kind) || member === undefined) continue;
    const members = membersOf.get(relation.to) ?? [];
    members.push(member);
    membersOf.set(relation.to, members);
  }

  const lineage = new Set([root]);
  const toVisit = [root];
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

function route(
  items: readonly DatasetItem[],
  relations: readonly DatasetRelation[],
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  searchParams: URLSearchParams,
): void {
  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.method === "GET" && pathname === "/items") {
    const windowQuery = parseWindowQuery(searchParams);
    const lineageQuery = parseLineageQuery(searchParams);
    for (const query of [windowQuery, lineageQuery]) {
      if (query !== undefined && "error" in query) {
        sendJson(response, 400, { error: query.error });
        return;
      }
    }
    const window = windowQuery as WindowQuery | undefined;
    const lineage = lineageQuery as LineageQuery | undefined;

    // The Thread's Items: a whole Lineage, or without one every Item.
    let threadItems: readonly DatasetItem[] = items;
    let root: DatasetItem | undefined;
    if (lineage !== undefined) {
      const itemsById = new Map(items.map((item) => [item.id, item]));
      root = itemsById.get(lineage.root);
      if (root === undefined) {
        sendJson(response, 404, { error: `no Item "${lineage.root}"` });
        return;
      }
      if (!isLineageRoot(root)) {
        sendJson(response, 400, { error: `"${lineage.root}" is not a Lineage Root` });
        return;
      }
      const ids = lineageOf(itemsById, relations, lineage);
      threadItems = items.filter((item) => ids.has(item.id));
    }

    // Without a window, the whole Thread is served. A Lineage's Root is always served, wherever
    // it is placed.
    const inWindow = window === undefined ? undefined : new Set(itemsWithin(threadItems, window));
    const served = threadItems.filter(
      (item) => inWindow === undefined || inWindow.has(item) || item === root,
    );
    // The body is exactly the ThreadWindow a Data Source answers with.
    const body: ThreadWindow = { items: served };
    sendJson(response, 200, body);
    return;
  }

  sendJson(response, 404, { error: "not found" });
}

export function createDevServer(options: DevServerOptions = {}) {
  const latencyMs = options.latencyMs ?? 0;
  const items = options.items ?? sampleItems;
  const relations = options.relations ?? sampleRelations;

  return createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    const requestLatencyMs = parseLatency(searchParams.get("latency")) ?? latencyMs;

    if (requestLatencyMs > 0) await delay(requestLatencyMs);
    route(items, relations, request, response, pathname, searchParams);
  });
}
