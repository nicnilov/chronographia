import { createServer, type ServerResponse } from "node:http";

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

export function createDevServer() {
  return createServer((request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "GET" && pathname === "/health") {
      sendJson(response, 200, { status: "ok" });
      return;
    }

    sendJson(response, 404, { error: "not found" });
  });
}
