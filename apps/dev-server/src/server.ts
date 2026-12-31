import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { type Item, placementTime, type ThreadWindow } from "@chronographia/core";
// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import { sampleItems } from "./sample-dataset.ts";

export interface DevServerOptions {
  /**
   * Artificial latency added before every response, in milliseconds. Defaults to 0.
   * A request's `latency` query parameter overrides it for that request.
   */
  latencyMs?: number;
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

/** A request for the Items placed within a window, from `fromMs` up to but excluding `toMs`. */
interface WindowQuery {
  readonly fromMs: number;
  readonly toMs: number;
  /** The Timeline's Placement Milestone list, in order of preference. */
  readonly placementMilestones: readonly string[];
}

/**
 * Reads a windowed query from `from`, `to` and repeated `placement` parameters. Returns
 * undefined when the request names no window, so all Items are served, and an error message
 * when the window or the Placement Milestone list is missing or invalid.
 */
function parseWindowQuery(searchParams: URLSearchParams): WindowQuery | string | undefined {
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (from === null && to === null) return undefined;
  if (from === null || to === null) return "a window needs both from and to";
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return "from and to must be ISO 8601 dates";
  }
  if (toMs < fromMs) return "from must not be after to";
  const placementMilestones = searchParams.getAll("placement");
  if (placementMilestones.length === 0) {
    return "a window needs at least one placement Milestone name";
  }
  return { fromMs, toMs, placementMilestones };
}

/** The Items whose Placement Milestone falls within the window, in dataset order. */
function itemsWithin({ fromMs, toMs, placementMilestones }: WindowQuery): Item[] {
  return sampleItems.filter((item) => {
    // Placed by the core package's own rules, so the server and the Timeline agree.
    const placementMs = placementTime(item, placementMilestones);
    return placementMs !== undefined && placementMs >= fromMs && placementMs < toMs;
  });
}

function route(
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
    if (typeof query === "string") {
      sendJson(response, 400, { error: query });
      return;
    }
    // The body is exactly the ThreadWindow a Data Source answers with. Without a window, every
    // Item is served.
    const body: ThreadWindow = { items: query === undefined ? sampleItems : itemsWithin(query) };
    sendJson(response, 200, body);
    return;
  }

  sendJson(response, 404, { error: "not found" });
}

export function createDevServer(options: DevServerOptions = {}) {
  const latencyMs = options.latencyMs ?? 0;

  return createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    const requestLatencyMs = parseLatency(searchParams.get("latency")) ?? latencyMs;

    if (requestLatencyMs > 0) await delay(requestLatencyMs);
    route(request, response, pathname, searchParams);
  });
}
