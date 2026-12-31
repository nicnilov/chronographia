import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import type { Item } from "@chronographia/core";
import { sampleItems } from "./sample-dataset.ts";

export interface DevServerOptions {
  /** Artificial latency added before every response, in milliseconds. Defaults to 0. */
  latencyMs?: number;
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function route(request: IncomingMessage, response: ServerResponse, pathname: string): void {
  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.method === "GET" && pathname === "/items") {
    const body: { items: readonly Item[] } = { items: sampleItems };
    sendJson(response, 200, body);
    return;
  }

  sendJson(response, 404, { error: "not found" });
}

export function createDevServer(options: DevServerOptions = {}) {
  const latencyMs = options.latencyMs ?? 0;

  return createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");

    if (latencyMs > 0) await delay(latencyMs);
    route(request, response, pathname);
  });
}
