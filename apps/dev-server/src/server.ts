import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import type { ThreadWindow } from "@chronographia/core";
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

function route(request: IncomingMessage, response: ServerResponse, pathname: string): void {
  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.method === "GET" && pathname === "/items") {
    // The body is exactly the ThreadWindow a Data Source answers with.
    const body: ThreadWindow = { items: sampleItems };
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
    route(request, response, pathname);
  });
}
