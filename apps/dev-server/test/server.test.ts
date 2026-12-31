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
  // Timers may fire a fraction of a millisecond early as measured by performance.now().
  const toleranceMs = 2;

  async function timeRequest(url: string): Promise<number> {
    const startedAt = performance.now();
    const response = await fetch(url);
    await response.json();
    return performance.now() - startedAt;
  }

  it("delays responses by the configured latency", async () => {
    const baseUrl = await start({ latencyMs });

    expect(await timeRequest(`${baseUrl}/items`)).toBeGreaterThanOrEqual(latencyMs - toleranceMs);
  });

  it("lets a latency query parameter override the configured latency", async () => {
    const baseUrl = await start();

    expect(await timeRequest(`${baseUrl}/items?latency=${latencyMs}`)).toBeGreaterThanOrEqual(
      latencyMs - toleranceMs,
    );
  });
});

describe("dev server windowed queries", () => {
  let baseUrl: string;

  beforeEach(async () => {
    baseUrl = await start();
  });

  /** GETs /items for a window with the given Placement Milestone list; returns the Item ids. */
  async function idsWithin(
    from: string,
    to: string,
    placementMilestones: readonly string[],
  ): Promise<string[]> {
    const query = new URLSearchParams({ from, to });
    for (const name of placementMilestones) query.append("placement", name);
    const response = await fetch(`${baseUrl}/items?${query}`);
    expect(response.status).toBe(200);
    const { items } = (await response.json()) as { items: Item[] };
    return items.map((item) => item.id);
  }

  it("returns only the Items placed within the window", async () => {
    // Seafire: no development start, first flight 1942-01-01. Miles M.52: development start
    // 1943-01-01, never flew. Every other Item is placed before 1940 or after 1945.
    expect(
      await idsWithin("1940-01-01", "1945-01-01", ["development-start", "first-flight"]),
    ).toEqual(["seafire", "miles-m52"]);
  });

  it("places each Item by the first Milestone it has from the Placement Milestone list", async () => {
    // The Hurricane and Bf 109 first flew in 1935 but were started in 1934, so the order of the
    // list decides whether they are placed in 1935.
    expect(
      await idsWithin("1935-01-01", "1936-01-01", ["first-flight", "development-start"]),
    ).toEqual(["hurricane", "bf-109"]);
    expect(
      await idsWithin("1935-01-01", "1936-01-01", ["development-start", "first-flight"]),
    ).toEqual([]);
    // With only one name listed, an Item without that Milestone is placed nowhere.
    expect(await idsWithin("1940-01-01", "1945-01-01", ["first-flight"])).toEqual(["seafire"]);
    expect(await idsWithin("1940-01-01", "1945-01-01", ["development-start"])).toEqual([
      "miles-m52",
    ]);
  });

  it("does not fall back past the first Milestone an Item has", async () => {
    // The Spitfire's development start (1934) places it, so its 1936 first flight, which is in
    // this window, does not.
    expect(
      await idsWithin("1936-01-01", "1937-01-01", ["development-start", "first-flight"]),
    ).toEqual([]);
    expect(await idsWithin("1936-01-01", "1937-01-01", ["first-flight"])).toEqual(["spitfire"]);
  });

  it("includes an Item placed exactly at the window's start", async () => {
    // The Spitfire, Hurricane and Bf 109 all have a development start of 1934-01-01.
    expect(await idsWithin("1934-01-01", "1934-01-02", ["development-start"])).toEqual([
      "spitfire",
      "hurricane",
      "bf-109",
    ]);
  });

  it("excludes an Item placed exactly at the window's end", async () => {
    expect(await idsWithin("1933-01-01", "1934-01-01", ["development-start"])).toEqual([]);
  });

  it("serves no Items for an empty window", async () => {
    expect(await idsWithin("1934-01-01", "1934-01-01", ["development-start"])).toEqual([]);
  });

  it.each([
    ["only a start", "from=1940-01-01&placement=first-flight"],
    ["only an end", "to=1945-01-01&placement=first-flight"],
    ["an unreadable start", "from=soon&to=1945-01-01&placement=first-flight"],
    ["an end before its start", "from=1945-01-01&to=1940-01-01&placement=first-flight"],
    ["no Placement Milestone list", "from=1940-01-01&to=1945-01-01"],
  ])("rejects a window with %s", async (_, query) => {
    const response = await fetch(`${baseUrl}/items?${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.any(String) });
  });
});

describe("dev server windowed queries over a given dataset", () => {
  const items: Item[] = [
    {
      // Its first listed Milestone has a date that can't be read; its second is in the window.
      id: "unreadable-first",
      title: "Unreadable first",
      imageUrl: "",
      description: "",
      milestones: { "first-flight": { date: "soon" }, "development-start": { date: "1941-01-01" } },
    },
    {
      // It lacks the first listed Milestone, so it falls back to the second.
      id: "missing-first",
      title: "Missing first",
      imageUrl: "",
      description: "",
      milestones: { "development-start": { date: "1941-01-01" } },
    },
  ];

  it("places no Item whose first listed Milestone has an unreadable date", async () => {
    const baseUrl = await start({ items });

    const response = await fetch(
      `${baseUrl}/items?from=1940-01-01&to=1945-01-01&placement=first-flight&placement=development-start`,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: Item[] };
    expect(body.items.map((item) => item.id)).toEqual(["missing-first"]);
  });
});
