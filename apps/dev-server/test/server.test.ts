import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Item } from "@chronographia/core";
import { createDevServer, type DevServerOptions, type SampleItemData } from "../src/server.ts";

/** An Item as the dev server stores it, which may carry a slug under `data`. */
type DatasetItem = Item<string, SampleItemData>;

let server: ReturnType<typeof createDevServer> | undefined;

/** Starts a dev server on a free port and returns its base URL; it is closed after each test. */
async function start(options?: DevServerOptions): Promise<string> {
  const started = createDevServer(options);
  server = started;
  await new Promise<void>((resolve) => started.listen(0, "127.0.0.1", resolve));
  const { port } = started.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

type Params = Record<string, string | readonly string[]>;

/** GETs /items with the given query parameters, repeating those given a list. */
async function getItems(baseUrl: string, params: Params) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const each of typeof value === "string" ? [value] : value) query.append(name, each);
  }
  const response = await fetch(`${baseUrl}/items?${query}`);
  const body = (await response.json()) as {
    items?: DatasetItem[];
    sections?: { value: string }[];
    error?: string;
  };
  return {
    status: response.status,
    ids: body.items?.map((item) => item.id),
    // The sample Items' readable slugs, which they carry under `data`.
    slugs: body.items?.map((item) => item.data?.slug),
    body,
  };
}

/** The id of the sample Item with the given slug, looked up over HTTP. */
async function idOfSlug(baseUrl: string, slug: string): Promise<string> {
  const response = await fetch(`${baseUrl}/items/by-slug/${encodeURIComponent(slug)}`);
  if (response.status !== 200) throw new Error(`No sample Item with slug "${slug}"`);
  return ((await response.json()) as Item).id;
}

/** The Main View and the MiG-21's Lineage of `variant-of` versions, fetched separately. */
async function getMainViewAndMigLineage(baseUrl: string) {
  const mainView = await getItems(baseUrl, {});
  const lineage = await getItems(baseUrl, {
    lineage: await idOfSlug(baseUrl, "mig-21"),
    lineageRelation: "variant-of",
  });
  return {
    mainView,
    lineage,
    items: [...(mainView.body.items ?? []), ...(lineage.body.items ?? [])],
  };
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
    const migId = await idOfSlug(baseUrl, "mig-21");
    expect(items.find((item) => item.id === migId)).toMatchObject({
      title: "MiG-21",
      milestones: { "first-flight": { date: "1955-02-14" } },
    });
  });

  it("serves only the Lineage Roots for the Main View, so the MiG-21 appears once and its versions don't", async () => {
    const { status, slugs, body } = await getItems(baseUrl, {});

    expect(status).toBe(200);
    expect(slugs?.filter((slug) => slug === "mig-21")).toHaveLength(1);
    for (const member of ["mig-21f-13", "mig-21pf", "mig-21mf", "mig-21bis", "spitfire-mk-ix"]) {
      expect(slugs).not.toContain(member);
    }
    // The Seafire is a Root of its own, as well as a member of the Spitfire's Lineage.
    expect(slugs).toEqual(expect.arrayContaining(["spitfire", "seafire"]));
    expect(body.items?.every((item) => item.root === true)).toBe(true);
  });

  it("serves only the Lineage Roots placed within a Main View window", async () => {
    // The MiG-21 (1955), F-4 (1958) and Tu-104 (1955) first flew in this window, and so did the
    // MiG-21F-13 (1958), which is only a version of the MiG-21.
    const { status, slugs } = await getItems(baseUrl, {
      from: "1955-01-01",
      to: "1960-01-01",
      milestoneKind: "first-flight",
    });

    expect(status).toBe(200);
    expect(slugs).toEqual(["mig-21", "f-4", "tu-104"]);
  });

  it("writes out root on every Item it serves, true on a Root and false on a member", async () => {
    const { mainView, lineage, items } = await getMainViewAndMigLineage(baseUrl);

    for (const item of items) {
      expect(item).toHaveProperty("root", expect.any(Boolean));
    }
    expect(mainView.body.items?.find((item) => item.data?.slug === "spitfire")).toHaveProperty(
      "root",
      true,
    );
    expect(lineage.body.items?.map(({ data, root }) => ({ slug: data?.slug, root }))).toEqual([
      { slug: "mig-21", root: true },
      { slug: "mig-21f-13", root: false },
      { slug: "mig-21pf", root: false },
      { slug: "mig-21mf", root: false },
      { slug: "mig-21bis", root: false },
    ]);
  });

  it("serves Items with and without a development start and a first flight", async () => {
    // The MiG-21bis has neither, and is only a member of the MiG-21's Lineage.
    const { items } = await getMainViewAndMigLineage(baseUrl);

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

  async function slugsWithin(
    from: string,
    to: string,
    milestoneKinds: readonly string[],
  ): Promise<(string | undefined)[]> {
    const result = await getItems(baseUrl, { from, to, milestoneKind: milestoneKinds });
    expect(result.status).toBe(200);
    return result.slugs ?? [];
  }

  it("returns only the Items placed within the window", async () => {
    // Seafire: no development start, first flight 1942. Miles M.52: development start
    // 1943-01-01, never flew. Every other Lineage Root is placed before 1940 or after 1945.
    expect(
      await slugsWithin("1940-01-01", "1945-01-01", ["development-start", "first-flight"]),
    ).toEqual(["seafire", "miles-m52"]);
  });

  it("places each Item by the first Milestone it has in the order of the Milestone kinds", async () => {
    // The Hurricane and Bf 109 first flew in 1935 but were started in 1934, so the order of the
    // list decides whether they are placed in 1935.
    expect(
      await slugsWithin("1935-01-01", "1936-01-01", ["first-flight", "development-start"]),
    ).toEqual(["hurricane", "bf-109"]);
    expect(
      await slugsWithin("1935-01-01", "1936-01-01", ["development-start", "first-flight"]),
    ).toEqual([]);
    // With only one name listed, an Item without that Milestone is placed nowhere.
    expect(await slugsWithin("1940-01-01", "1945-01-01", ["first-flight"])).toEqual(["seafire"]);
    expect(await slugsWithin("1940-01-01", "1945-01-01", ["development-start"])).toEqual([
      "miles-m52",
    ]);
  });

  it("does not fall back past the first Milestone an Item has", async () => {
    // The Spitfire's development start (1934) places it, so its 1936 first flight, which is in
    // this window, does not.
    expect(
      await slugsWithin("1936-01-01", "1937-01-01", ["development-start", "first-flight"]),
    ).toEqual([]);
    expect(await slugsWithin("1936-01-01", "1937-01-01", ["first-flight"])).toEqual(["spitfire"]);
  });

  it("includes an Item placed exactly at the window's start", async () => {
    // The Spitfire, Hurricane and Bf 109 all have a development start of 1934-01-01.
    expect(await slugsWithin("1934-01-01", "1934-01-02", ["development-start"])).toEqual([
      "spitfire",
      "hurricane",
      "bf-109",
    ]);
  });

  it("excludes an Item placed exactly at the window's end", async () => {
    expect(await slugsWithin("1933-01-01", "1934-01-01", ["development-start"])).toEqual([]);
  });

  it("serves no Items for an empty window", async () => {
    expect(await slugsWithin("1934-01-01", "1934-01-01", ["development-start"])).toEqual([]);
  });

  it.each([
    ["only a start", "from=1940-01-01&milestoneKind=first-flight"],
    ["only an end", "to=1945-01-01&milestoneKind=first-flight"],
    ["an unreadable start", "from=soon&to=1945-01-01&milestoneKind=first-flight"],
    ["an end before its start", "from=1945-01-01&to=1940-01-01&milestoneKind=first-flight"],
    ["no Milestone kinds", "from=1940-01-01&to=1945-01-01"],
  ])("rejects a window with %s", async (_, query) => {
    const response = await fetch(`${baseUrl}/items?${query}`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.any(String) });
  });
});

describe("dev server windowed queries over a given dataset", () => {
  const items: DatasetItem[] = [
    {
      // Its first listed Milestone has a date that can't be read; its second is in the window.
      id: "unreadable-first",
      title: "Unreadable first",
      imageUrl: "",
      description: "",
      root: true,
      tags: {},
      milestones: { "first-flight": { date: "soon" }, "development-start": { date: "1941-01-01" } },
    },
    {
      // It lacks the first listed Milestone, so it falls back to the second.
      id: "missing-first",
      title: "Missing first",
      imageUrl: "",
      description: "",
      root: true,
      tags: {},
      milestones: { "development-start": { date: "1941-01-01" } },
    },
    {
      // It has only a service entry, the third listed kind.
      id: "service-entry-only",
      title: "Service entry only",
      imageUrl: "",
      description: "",
      root: true,
      tags: {},
      milestones: { "service-entry": { date: "1972-01-01" } },
    },
  ];

  it("places an Item with none of the higher-priority kinds by the first declared kind it has", async () => {
    const baseUrl = await start({ dataset: { items, relations: [] } });

    const result = await getItems(baseUrl, {
      from: "1970-01-01",
      to: "1975-01-01",
      milestoneKind: ["development-start", "first-flight", "service-entry", "retired"],
    });

    expect(result).toMatchObject({ status: 200, ids: ["service-entry-only"] });
  });

  it("places no Item whose first listed Milestone has an unreadable date", async () => {
    const baseUrl = await start({ dataset: { items, relations: [] } });

    const response = await fetch(
      `${baseUrl}/items?from=1940-01-01&to=1945-01-01&milestoneKind=first-flight&milestoneKind=development-start`,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: Item[] };
    expect(body.items.map((item) => item.id)).toEqual(["missing-first"]);
  });
});

describe("dev server data", () => {
  // The server serves its data unchecked (ADR-0003). These Items break the rule, so they are cast
  // past the types.
  const broken = [
    { id: "no-milestone", title: "", imageUrl: "", description: "", root: true, milestones: {} },
    {
      id: "undeclared",
      title: "",
      imageUrl: "",
      description: "",
      root: true,
      milestones: { "not-declared": { date: "1941-01-01" } },
    },
  ] as unknown as DatasetItem[];

  it("serves Items as they are, without checking them", async () => {
    const baseUrl = await start({ dataset: { items: broken, relations: [] } });

    const { status, body } = await getItems(baseUrl, {});

    expect(status).toBe(200);
    expect(body.items).toEqual(broken);
  });

  it("places no Item without a usable Milestone in a window, and still answers", async () => {
    const baseUrl = await start({ dataset: { items: broken, relations: [] } });

    const result = await getItems(baseUrl, {
      from: "1940-01-01",
      to: "1945-01-01",
      milestoneKind: "first-flight",
    });

    expect(result).toMatchObject({ status: 200, ids: [] });
  });
});

describe("dev server data without root", () => {
  // A given dataset is served unchecked (ADR-0003), and `root` is filled in only where an Item is
  // added to the sample dataset (ADR-0004). These Items leave it out, so they are cast past the
  // types.
  const items = [
    { id: "root", title: "", imageUrl: "", description: "", root: true, milestones: {} },
    { id: "unmarked", title: "", imageUrl: "", description: "", milestones: {} },
  ] as unknown as DatasetItem[];
  const relations = [{ from: "unmarked", to: "root", kind: "variant-of" }];

  it("never reads a missing root as true, so the Item is not on the Main View", async () => {
    const baseUrl = await start({ dataset: { items, relations } });

    expect(await getItems(baseUrl, {})).toMatchObject({ status: 200, ids: ["root"] });
    expect(
      await getItems(baseUrl, { lineage: "unmarked", lineageRelation: "variant-of" }),
    ).toMatchObject({ status: 400 });
  });

  it("serves the Item as stored, without filling root in", async () => {
    const baseUrl = await start({ dataset: { items, relations } });

    const { body } = await getItems(baseUrl, { lineage: "root", lineageRelation: "variant-of" });

    expect(body.items).toEqual(items);
    expect(body.items?.[1]).not.toHaveProperty("root");
  });
});

describe("dev server Lineage queries", () => {
  let baseUrl: string;

  beforeEach(async () => {
    baseUrl = await start();
  });

  /** GETs a sample Lineage, named by its Root's slug, which is turned into the Root's id. */
  const lineage = async ({ lineage: rootSlug, ...params }: Params & { lineage: string }) =>
    getItems(baseUrl, { lineage: await idOfSlug(baseUrl, rootSlug), ...params });

  it("returns the Lineage's members within the window, and its Root whatever the window", async () => {
    // The Spitfire was started in 1934 and first flew in 1936, so it is outside this window. The
    // Mk IX (1942) and Mk XIV (1943) are inside it, and the F Mk 24 (1946) is not.
    const { status, slugs } = await lineage({
      lineage: "spitfire",
      lineageRelation: "variant-of",
      from: "1942-01-01",
      to: "1945-01-01",
      milestoneKind: "first-flight",
    });

    expect(status).toBe(200);
    expect(slugs).toEqual(["spitfire", "spitfire-mk-ix", "spitfire-mk-xiv", "seafire"]);
  });

  it("includes another Lineage Root it reaches, but not that Root's members", async () => {
    // The Seafire is a Root and a variant of the Spitfire. Its own variants, the Seafire F Mk XV
    // and F Mk 47, belong only to the Seafire's Lineage.
    expect(await lineage({ lineage: "spitfire", lineageRelation: "variant-of" })).toMatchObject({
      status: 200,
      slugs: ["spitfire", "spitfire-mk-ix", "spitfire-mk-xiv", "spitfire-f-24", "seafire"],
    });
    expect(await lineage({ lineage: "seafire", lineageRelation: "variant-of" })).toMatchObject({
      status: 200,
      slugs: ["seafire", "seafire-f-xv", "seafire-f-47"],
    });
  });

  it("follows only the Relation kinds the request names as Lineage Relations", async () => {
    // The Tu-104 airliner is derived-from the Tu-16 bomber, not a variant-of it.
    expect(await lineage({ lineage: "tu-16", lineageRelation: "variant-of" })).toMatchObject({
      slugs: ["tu-16"],
    });
    expect(await lineage({ lineage: "tu-16", lineageRelation: "derived-from" })).toMatchObject({
      slugs: ["tu-16", "tu-104"],
    });
    expect(
      await lineage({ lineage: "spitfire", lineageRelation: ["derived-from", "variant-of"] }),
    ).toMatchObject({
      slugs: ["spitfire", "spitfire-mk-ix", "spitfire-mk-xiv", "spitfire-f-24", "seafire"],
    });
  });

  it.each([
    ["no Lineage Relation kind", { lineage: "spitfire" }, 400],
    ["an Item that is not a Root", { lineage: "mig-21bis", lineageRelation: "variant-of" }, 400],
    [
      "an invalid window",
      { lineage: "spitfire", lineageRelation: "variant-of", from: "1940-01-01" },
      400,
    ],
  ])("rejects a Lineage with %s", async (_, query, status) => {
    const result = await lineage(query);

    expect(result.status).toBe(status);
    expect(result.body).toMatchObject({ error: expect.any(String) });
  });

  it("answers a Lineage with an unknown Root with 404", async () => {
    // A well-formed UUID that no sample Item has.
    const result = await getItems(baseUrl, {
      lineage: "00000000-0000-7000-8000-000000000000",
      lineageRelation: "variant-of",
    });

    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({ error: expect.any(String) });
  });

  it("names the missing parameter when a Lineage request has no lineageRelation", async () => {
    const result = await lineage({ lineage: "spitfire" });

    expect(result.status).toBe(400);
    expect(result.body).toEqual({
      error:
        "a Lineage request needs at least one lineageRelation parameter, such as lineageRelation=variant-of",
    });
  });
});

describe("dev server Lineage queries over a given graph", () => {
  function item(id: string, root = true): DatasetItem {
    return {
      id,
      title: id,
      imageUrl: "",
      description: "",
      root,
      tags: {},
      milestones: { "first-flight": { date: "1950-01-01" } },
    };
  }

  async function lineageIds(baseUrl: string, rootId: string): Promise<string[]> {
    const result = await getItems(baseUrl, { lineage: rootId, lineageRelation: "variant-of" });
    expect(result.status).toBe(200);
    return result.ids ?? [];
  }

  it("finishes on a cycle of Lineage Relations", async () => {
    // a and b are each a variant of the other, and a is also a variant of the Root.
    const items = [item("root"), item("a", false), item("b", false)];
    const relations = [
      { from: "a", to: "root", kind: "variant-of" },
      { from: "b", to: "a", kind: "variant-of" },
      { from: "a", to: "b", kind: "variant-of" },
      { from: "root", to: "b", kind: "variant-of" },
    ];

    const baseUrl = await start({ dataset: { items, relations } });

    expect(await lineageIds(baseUrl, "root")).toEqual(["root", "a", "b"]);
  });

  it("serves an Item reached along several paths once, and in each Lineage it belongs to", async () => {
    // The hybrid draws on both the left and right members, which are variants of one Root. It
    // is also a variant of a second Root.
    const items = [
      item("root"),
      item("left", false),
      item("right", false),
      item("hybrid", false),
      item("other-root", true),
    ];
    const relations = [
      { from: "left", to: "root", kind: "variant-of" },
      { from: "right", to: "root", kind: "variant-of" },
      { from: "hybrid", to: "left", kind: "variant-of" },
      { from: "hybrid", to: "right", kind: "variant-of" },
      { from: "hybrid", to: "other-root", kind: "variant-of" },
    ];

    const baseUrl = await start({ dataset: { items, relations } });

    expect(await lineageIds(baseUrl, "root")).toEqual(["root", "left", "right", "hybrid"]);
    expect(await lineageIds(baseUrl, "other-root")).toEqual(["hybrid", "other-root"]);
  });
});

describe("dev server sample ids and slugs", () => {
  // A UUIDv7 in its canonical text form.
  const uuidV7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it("gives every sample Item a UUIDv7 for its id and a readable slug under data", async () => {
    const baseUrl = await start();

    const roots = (await getItems(baseUrl, {})).body.items ?? [];
    const served = [...roots];
    for (const root of roots) {
      const lineage = await getItems(baseUrl, {
        lineage: root.id,
        lineageRelation: ["variant-of", "derived-from"],
      });
      served.push(...(lineage.body.items ?? []));
    }

    // A Root is served again in its own Lineage, so each Item is counted once, by its id.
    const items = [...new Map(served.map((item) => [item.id, item])).values()];
    expect(items.length).toBeGreaterThan(roots.length);
    for (const item of items) {
      expect(item.id).toMatch(uuidV7);
      expect(item.data?.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    expect(new Set(items.map((item) => item.data?.slug)).size).toBe(items.length);
  });

  it("looks a sample Item up by its slug", async () => {
    const baseUrl = await start();

    const response = await fetch(`${baseUrl}/items/by-slug/mig-21`);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    const item = (await response.json()) as DatasetItem;
    expect(item).toMatchObject({ title: "MiG-21", root: true, data: { slug: "mig-21" } });
    expect(item.id).toMatch(uuidV7);
  });

  it("answers an unknown slug with 404", async () => {
    const baseUrl = await start();

    const response = await fetch(`${baseUrl}/items/by-slug/no-such-slug`);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: expect.any(String) });
  });

  it("answers a slug with a malformed escape with 400, and keeps serving", async () => {
    const baseUrl = await start();

    const response = await fetch(`${baseUrl}/items/by-slug/%E0`);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: expect.any(String) });
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
  });

  it("serves the MiG-21's Lineage for its id, found by slug, but not for its slug", async () => {
    const baseUrl = await start();
    const migId = await idOfSlug(baseUrl, "mig-21");

    const byId = await getItems(baseUrl, { lineage: migId, lineageRelation: "variant-of" });
    const bySlug = await getItems(baseUrl, { lineage: "mig-21", lineageRelation: "variant-of" });

    expect(byId).toMatchObject({
      status: 200,
      slugs: ["mig-21", "mig-21f-13", "mig-21pf", "mig-21mf", "mig-21bis"],
    });
    expect(byId.ids?.[0]).toBe(migId);
    expect(bySlug.status).toBe(404);
  });
});

describe("dev server request log", () => {
  it("logs each request with its window and status, so windowed loading can be watched", async () => {
    const lines: string[] = [];
    const baseUrl = await start({ log: (line) => lines.push(line) });

    const { status } = await getItems(baseUrl, {
      from: "1940-01-01T00:00:00.000Z",
      to: "1945-01-01T00:00:00.000Z",
      milestoneKind: "first-flight",
    });

    expect(status).toBe(200);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain(
      "GET /items?from=1940-01-01T00:00:00.000Z&to=1945-01-01T00:00:00.000Z&milestoneKind=first-flight",
    );
    expect(lines[0]).toMatch(/ -> 200$/);
  });
});

describe("dev server Section lists", () => {
  function item(id: string, manufacturers: readonly string[], firstFlight: string): DatasetItem {
    return {
      id,
      title: id,
      imageUrl: "",
      description: "",
      root: true,
      tags: { manufacturer: manufacturers, role: ["military"] },
      milestones: { "first-flight": { date: firstFlight } },
    };
  }

  const items = [
    item("spitfire", ["Supermarine"], "1936-03-05"),
    item("hurricane", ["Hawker"], "1935-11-06"),
    item("mig-21", ["Mikoyan-Gurevich"], "1955-02-14"),
    { ...item("mig-21f-13", ["Mikoyan-Gurevich", "Znamya Truda"], "1958-01-01"), root: false },
  ];
  const relations = [{ from: "mig-21f-13", to: "mig-21", kind: "variant-of" }];
  const window = { from: "1950-01-01", to: "1960-01-01", milestoneKind: "first-flight" };

  it("includes the Thread's complete Section list in a windowed response, whatever the window holds", async () => {
    const baseUrl = await start({ dataset: { items, relations } });

    const { status, ids, body } = await getItems(baseUrl, { ...window, groupBy: "manufacturer" });

    expect(status).toBe(200);
    expect(ids).toEqual(["mig-21"]);
    // Only the Main View's Items, its Lineage Roots, give it Sections.
    expect(body.sections).toEqual([
      { value: "Hawker" },
      { value: "Mikoyan-Gurevich" },
      { value: "Supermarine" },
    ]);
  });

  it("lists a Lineage's Sections from its own Items", async () => {
    const baseUrl = await start({ dataset: { items, relations } });

    const { body } = await getItems(baseUrl, {
      ...window,
      lineage: "mig-21",
      lineageRelation: "variant-of",
      groupBy: "manufacturer",
    });

    expect(body.sections).toEqual([{ value: "Mikoyan-Gurevich" }, { value: "Znamya Truda" }]);
  });

  it("lists no Sections without a groupBy key", async () => {
    const baseUrl = await start({ dataset: { items, relations } });

    const { body } = await getItems(baseUrl, window);

    expect(body.sections).toEqual([]);
  });

  it("divides the sample Main View by manufacturer, across several manufacturers", async () => {
    const baseUrl = await start();

    const { body } = await getItems(baseUrl, { groupBy: "manufacturer" });
    const values = body.sections?.map((section) => section.value);

    expect(values).toEqual(
      expect.arrayContaining(["Supermarine", "Messerschmitt", "Mikoyan-Gurevich", "Tupolev"]),
    );
    // Every Root has a manufacturer and a role, so each is in a Section.
    for (const served of body.items ?? []) {
      expect(served.tags.manufacturer?.length).toBeGreaterThan(0);
      expect(served.tags.role?.length).toBeGreaterThan(0);
    }
  });
});
