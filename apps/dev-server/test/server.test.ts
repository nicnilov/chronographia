import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Item } from "@chronographia/core";
import { createDevServer, type DevServerOptions } from "../src/server.ts";

let server: ReturnType<typeof createDevServer> | undefined;

/** Starts a dev server on a free port and returns its base URL; it is closed after each test. */
async function start(options?: DevServerOptions): Promise<string> {
  const started = createDevServer(options);
  server = started;
  await new Promise<void>((resolve) => started.listen(0, "127.0.0.1", resolve));
  const { port } = started.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  const started = server;
  server = undefined;
  if (!started) return;
  await new Promise<void>((resolve, reject) =>
    started.close((error) => (error ? reject(error) : resolve())),
  );
});

describe("dev server", () => {
  let baseUrl: string;

  beforeEach(async () => {
    baseUrl = await start();
  });

  it("answers a health check with JSON", async () => {
    const response = await fetch(`${baseUrl}/health`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("answers unknown paths with 404", async () => {
    const response = await fetch(`${baseUrl}/no-such-path`);

    expect(response.status).toBe(404);
  });

  it("serves the sample Items as JSON", async () => {
    const response = await fetch(`${baseUrl}/items`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    const { items } = (await response.json()) as { items: Item[] };
    expect(items.length).toBeGreaterThanOrEqual(12);
    expect(items.find((item) => item.id === "mig-21")).toMatchObject({
      title: "MiG-21",
      milestones: { "first-flight": { date: "1955-02-14" } },
    });
  });

  it("serves Items with and without a development start and a first flight", async () => {
    const response = await fetch(`${baseUrl}/items`);
    const { items } = (await response.json()) as { items: Item[] };

    const present = items.map((item) => ({
      developmentStart: "development-start" in item.milestones,
      firstFlight: "first-flight" in item.milestones,
    }));
    expect(present).toContainEqual({ developmentStart: true, firstFlight: true });
    expect(present).toContainEqual({ developmentStart: false, firstFlight: true });
    expect(present).toContainEqual({ developmentStart: true, firstFlight: false });
    expect(present).toContainEqual({ developmentStart: false, firstFlight: false });
  });
});

describe("dev server latency", () => {
  const latencyMs = 60;

  async function timeRequest(url: string): Promise<number> {
    const startedAt = performance.now();
    const response = await fetch(url);
    await response.json();
    return performance.now() - startedAt;
  }

  it("delays responses by the configured latency", async () => {
    const baseUrl = await start({ latencyMs });

    expect(await timeRequest(`${baseUrl}/items`)).toBeGreaterThanOrEqual(latencyMs);
  });

  it("lets a latency query parameter override the configured latency", async () => {
    const baseUrl = await start();

    expect(await timeRequest(`${baseUrl}/items?latency=${latencyMs}`)).toBeGreaterThanOrEqual(
      latencyMs,
    );
  });
});
