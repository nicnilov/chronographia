// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. They check the rules of ADR-0004 and
// ADR-0005: the Item schema is strict, so `root` and `tags` are always written out, and a host's own keys live
// under `data`, typed by the host.
import { createTimeline, type DataSource, type Item } from "@chronographia/core";

const fields = {
  id: "x",
  title: "X",
  imageUrl: "",
  description: "",
  milestones: { "first-flight": { date: "1955-02-14" } },
  tags: {},
};

export const lineageRoot: Item = { ...fields, root: true };

export const memberOnly: Item = { ...fields, root: false };

// @ts-expect-error `root` is required, even on a Lineage Root.
export const rootLeftOut: Item = { ...fields };

/** A host's own keys, which it carries on each Item under `data`. */
interface Aircraft {
  readonly slug: string;
  readonly crew: number;
}

export const withHostData: Item<string, Aircraft> = {
  ...fields,
  root: true,
  data: { slug: "mig-21", crew: 1 },
};

// `data` may be left out.
export const withoutHostData: Item<string, Aircraft> = { ...fields, root: true };

// `data` takes the host's own type.
export const slug: string | undefined = withHostData.data?.slug;

export const wrongHostData: Item<string, Aircraft> = {
  ...fields,
  root: true,
  // @ts-expect-error `data` holds the host's type, and a slug is a string.
  data: { slug: 21, crew: 1 },
};

export const besideLibraryKeys: Item<string, Aircraft> = {
  ...fields,
  root: true,
  // @ts-expect-error A host key goes under `data`, not beside the library's keys.
  slug: "mig-21",
};

// @ts-expect-error `tags` is required, as `{}` on an Item with none.
export const tagsLeftOut: Item = { ...lineageRoot, tags: undefined };

export const severalValues: Item = {
  ...lineageRoot,
  tags: { manufacturer: ["Aérospatiale", "BAC"], role: ["civil"] },
};

// @ts-expect-error A Tag key's values are a list of strings, even when there is one value.
export const singleValue: Item = { ...lineageRoot, tags: { manufacturer: "Supermarine" } };

// Without a declared `data` type, the host's keys are unknown until the host checks them.
// @ts-expect-error `data` is `unknown` by default.
export const untypedSlug: string | undefined = lineageRoot.data?.slug;

declare const container: HTMLElement;
declare const servesAircraft: DataSource<"first-flight", Aircraft>;

// The host's `data` type is inferred from the Data Source, and reaches the Card renderer.
createTimeline({
  container,
  dataSource: servesAircraft,
  milestoneKinds: ["first-flight"],
  visibleRange: { start: new Date("1930-01-01"), end: new Date("1975-01-01") },
  zoomBounds: { minDurationMs: 1, maxDurationMs: 2 },
  renderCard: ({ item }) => document.createTextNode(item.data?.slug ?? ""),
});

createTimeline({
  container,
  dataSource: servesAircraft,
  milestoneKinds: ["first-flight"],
  visibleRange: { start: new Date("1930-01-01"), end: new Date("1975-01-01") },
  zoomBounds: { minDurationMs: 1, maxDurationMs: 2 },
  // @ts-expect-error The host's `data` type has no `registration`.
  renderCard: ({ item }) => document.createTextNode(item.data?.registration ?? ""),
});
