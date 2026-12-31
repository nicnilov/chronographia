import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { type Item, placementTime, type ThreadWindow, type TimeRange } from "@chronographia/core";
// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import { sampleItems } from "./sample-dataset.ts";

export interface DevServerOptions {
  /**
   * Artificial latency added before every response, in milliseconds. Defaults to 0.
   * A request's `latency` query parameter overrides it for that request.
   */
  latencyMs?: number;
  /** The Items served, in dataset order. Defaults to the sample aviation dataset. */
  items?: readonly Item[];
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

/** Why a windowed query was rejected. */
interface InvalidWindowQuery {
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
 * undefined when the request names no window, so all Items are served, and an
 * InvalidWindowQuery when the window or the Placement Milestone list is missing or invalid.
 */
function parseWindowQuery(
  searchParams: URLSearchParams,
): WindowQuery | InvalidWindowQuery | undefined {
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

function route(
  items: readonly Item[],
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
    const query = parseWindowQuery(searchParams);
    if (query !== undefined && "error" in query) {
      sendJson(response, 400, { error: query.error });
      return;
    }
    // The body is exactly the ThreadWindow a Data Source answers with. Without a window, every
    // Item is served.
    const body: ThreadWindow = { items: query === undefined ? items : itemsWithin(items, query) };
    sendJson(response, 200, body);
    return;
  }

  sendJson(response, 404, { error: "not found" });
}

export function createDevServer(options: DevServerOptions = {}) {
  const latencyMs = options.latencyMs ?? 0;
  const items = options.items ?? sampleItems;

  return createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    const requestLatencyMs = parseLatency(searchParams.get("latency")) ?? latencyMs;

    if (requestLatencyMs > 0) await delay(requestLatencyMs);
    route(items, request, response, pathname, searchParams);
  });
}
