import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Item } from "@chronographia/core";
import { createDevServer } from "../src/server.ts";

describe("dev server", () => {
  let server: ReturnType<typeof createDevServer>;
  let baseUrl: string;

  beforeEach(async () => {
    server = createDevServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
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
    expect(items.some((item) => !("development-start" in item.milestones))).toBe(true);
  });
});

describe("dev server latency", () => {
  const latencyMs = 60;
  let server: ReturnType<typeof createDevServer>;

  async function start(options?: Parameters<typeof createDevServer>[0]): Promise<string> {
    server = createDevServer(options);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  async function timeRequest(url: string): Promise<number> {
    const startedAt = performance.now();
    const response = await fetch(url);
    await response.json();
    return performance.now() - startedAt;
  }

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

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
