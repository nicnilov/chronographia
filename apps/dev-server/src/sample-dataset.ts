import type { HistoricalDate, Item, Tags } from "@chronographia/core";

// A small sample aviation dataset of real aircraft. Dates are plain calendar dates for now;
// where only the year or month is known, the first day of it stands in until Historical
// Dates gain a precision. Later tickets add Item Details, and serve Relations.
//
// Each Item's id is an opaque UUID (UUIDv7), as a real backend's might be. Each also carries a
// readable slug, such as "mig-21", as the dev page's own key under `data` (ADR-0005), so the dev
// page's URLs can name Items by slug. The library knows nothing of slugs.

/**
 * The Milestone kinds the sample dataset uses. Every sample Item is typed against them, so
 * `pnpm typecheck` checks the dataset (ADR-0003). The dev page declares the same kinds, in its own
 * placement priority order, and its typecheck fails if the two lists differ.
 */
export const sampleMilestoneKinds = [
  "development-start",
  "first-flight",
  "service-entry",
  "retired",
] as const;

export type SampleMilestoneKind = (typeof sampleMilestoneKinds)[number];

/**
 * The dev page's own keys on a sample Item, carried under the Item's `data` (ADR-0005).
 */
export interface SampleItemData {
  /**
   * A readable name for the Item, such as "mig-21", unique within the dataset. The dev page's
   * URLs name Items by slug, and turn it into the Item's id through the dev server's
   * `/items/by-slug/...` lookup.
   */
  readonly slug: string;
}

/**
 * An Item as a dataset author writes it, with Milestones of the declared kinds `Kind` and its slug
 * under `data`. `root` may be left out on a Lineage Root: `insertItem` writes it out as `true`
 * when the Item is inserted (ADR-0004). Give `root: false` for an Item that is only a member of
 * another Lineage. `tags` may be left out too, and is written out as `{}`.
 */
export type ItemToInsert<Kind extends string = string> = Omit<
  Item<Kind, SampleItemData>,
  "root" | "tags" | "data"
> & {
  readonly root?: boolean;
  readonly tags?: Tags;
  readonly data: SampleItemData;
};

/**
 * Inserts an Item to insert as the Item the dev server stores and serves, with `root` and `tags`
 * always written out: an Item to insert that leaves `root` out is a Lineage Root, and one that
 * leaves `tags` out has none (ADR-0004). This is the only place either is defaulted; the server
 * serves Items as stored and never fills them in per request.
 */
function insertItem<Kind extends string>(item: ItemToInsert<Kind>): Item<Kind, SampleItemData> {
  return { ...item, root: item.root ?? true, tags: item.tags ?? {} };
}

/**
 * A Relation as the dev server holds it: the Item with id `from` relates to the one with id `to`
 * as `kind` says. For a Lineage Relation such as variant-of, `from` is the member and `to` the
 * Item it derives from, so a Lineage grows from a Root along Relations that point to it.
 * Relations are not served yet.
 */
export interface DatasetRelation {
  readonly from: string;
  readonly to: string;
  readonly kind: string;
}

function on(date: string): HistoricalDate {
  return { date };
}

function placeholderImage(title: string): string {
  return `https://placehold.co/320x200?text=${encodeURIComponent(title)}`;
}

const sampleItemsToInsert: readonly ItemToInsert<SampleMilestoneKind>[] = [
  {
    id: "01a2d645-5e00-7aae-aa95-c128c0344e41",
    data: { slug: "spitfire" },
    title: "Supermarine Spitfire",
    imageUrl: placeholderImage("Supermarine Spitfire"),
    description: "British single-seat fighter of the Second World War.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1936-03-05"),
      "service-entry": on("1938-08-04"),
      retired: on("1961-01-01"),
    },
  },
  {
    id: "01a2d645-5e01-780e-a2ab-1d741c3386a1",
    data: { slug: "spitfire-mk-ix" },
    title: "Spitfire Mk IX",
    imageUrl: placeholderImage("Spitfire Mk IX"),
    description: "Spitfire with a two-stage Merlin, rushed into service to match the Fw 190.",
    root: false,
    milestones: {
      "first-flight": on("1942-01-01"),
      "service-entry": on("1942-07-01"),
    },
  },
  {
    id: "01a2d645-5e02-7381-81e5-187cd2f9a484",
    data: { slug: "spitfire-mk-xiv" },
    title: "Spitfire Mk XIV",
    imageUrl: placeholderImage("Spitfire Mk XIV"),
    description: "Griffon-engined Spitfire, fast enough to catch V-1 flying bombs.",
    root: false,
    milestones: {
      "first-flight": on("1943-01-01"),
      "service-entry": on("1944-01-01"),
    },
  },
  {
    id: "01a2d645-5e03-7485-b472-6e702f323f63",
    data: { slug: "spitfire-f-24" },
    title: "Spitfire F Mk 24",
    imageUrl: placeholderImage("Spitfire F Mk 24"),
    description: "The last Spitfire version, with a redesigned wing and a larger fuel load.",
    root: false,
    milestones: {
      "first-flight": on("1946-01-01"),
    },
  },
  {
    // A Lineage Root of its own, and also a member of the Spitfire's Lineage.
    id: "01a2d645-5e04-74a3-bf21-b03465e7d1ee",
    data: { slug: "seafire" },
    title: "Supermarine Seafire",
    imageUrl: placeholderImage("Supermarine Seafire"),
    description: "Naval version of the Spitfire, adapted for carrier operations.",
    milestones: {
      "first-flight": on("1942-01-01"),
      "service-entry": on("1942-06-01"),
      retired: on("1954-01-01"),
    },
  },
  {
    id: "01a2d645-5e05-7ed7-a660-ecaab3ad08d5",
    data: { slug: "seafire-f-xv" },
    title: "Seafire F Mk XV",
    imageUrl: placeholderImage("Seafire F Mk XV"),
    description: "Griffon-engined Seafire, too late for the war against Japan.",
    root: false,
    milestones: {
      "first-flight": on("1944-01-01"),
    },
  },
  {
    id: "01a2d645-5e06-7699-ae3e-3f3919681a1c",
    data: { slug: "seafire-f-47" },
    title: "Seafire F Mk 47",
    imageUrl: placeholderImage("Seafire F Mk 47"),
    description: "The final Seafire, with folding wings and contra-rotating propellers.",
    root: false,
    milestones: {
      "first-flight": on("1946-01-01"),
    },
  },
  {
    id: "01a2d645-5e07-7cc0-9246-4851be970a89",
    data: { slug: "hurricane" },
    title: "Hawker Hurricane",
    imageUrl: placeholderImage("Hawker Hurricane"),
    description: "British fighter that bore much of the Battle of Britain.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1935-11-06"),
      "service-entry": on("1937-12-01"),
      retired: on("1947-01-01"),
    },
  },
  {
    id: "01a2d645-5e08-7b6f-9ab7-8ba6e67881e0",
    data: { slug: "bf-109" },
    title: "Messerschmitt Bf 109",
    imageUrl: placeholderImage("Messerschmitt Bf 109"),
    description: "German fighter built in greater numbers than any other.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1935-05-29"),
      "service-entry": on("1937-02-01"),
      retired: on("1965-12-27"),
    },
  },
  {
    // Never flew, so it has a development start but no first flight.
    id: "01a2d645-5e09-7b97-9787-1f4a89553e79",
    data: { slug: "miles-m52" },
    title: "Miles M.52",
    imageUrl: placeholderImage("Miles M.52"),
    description: "British supersonic research aircraft, cancelled in 1946 before it flew.",
    milestones: {
      "development-start": on("1943-01-01"),
    },
  },
  {
    id: "01a2d645-5e0a-79c1-afbe-9b03970f848e",
    data: { slug: "mig-15" },
    title: "MiG-15",
    imageUrl: placeholderImage("MiG-15"),
    description: "Soviet swept-wing jet fighter that met the F-86 over Korea.",
    milestones: {
      "first-flight": on("1947-12-30"),
      "service-entry": on("1949-01-01"),
    },
  },
  {
    id: "01a2d645-5e0b-7867-aef2-3dbbd4ef162c",
    data: { slug: "f-86" },
    title: "North American F-86 Sabre",
    imageUrl: placeholderImage("North American F-86 Sabre"),
    description: "American swept-wing jet fighter of the Korean War.",
    milestones: {
      "first-flight": on("1947-10-01"),
      "service-entry": on("1949-02-01"),
    },
  },
  {
    id: "01a2d645-5e0c-73ed-83e2-d0a5a568a50e",
    data: { slug: "mig-21" },
    title: "MiG-21",
    imageUrl: placeholderImage("MiG-21"),
    description: "Soviet delta-wing supersonic fighter, built in dozens of versions.",
    milestones: {
      "development-start": on("1953-01-01"),
      "first-flight": on("1955-02-14"),
      "service-entry": on("1959-01-01"),
    },
  },
  {
    id: "01a2d645-5e0d-7e64-890f-04bf7adaa80b",
    data: { slug: "mig-21f-13" },
    title: "MiG-21F-13",
    imageUrl: placeholderImage("MiG-21F-13"),
    description: "The first MiG-21 built in large numbers, a clear-weather day fighter.",
    root: false,
    milestones: {
      "first-flight": on("1958-01-01"),
      "service-entry": on("1960-01-01"),
    },
  },
  {
    id: "01a2d645-5e0e-7199-ab1e-1c8f65886f82",
    data: { slug: "mig-21pf" },
    title: "MiG-21PF",
    imageUrl: placeholderImage("MiG-21PF"),
    description:
      "MiG-21 with a search radar in an enlarged nose cone, for all-weather interception.",
    root: false,
    milestones: {
      "first-flight": on("1960-01-01"),
      "service-entry": on("1962-01-01"),
    },
  },
  {
    id: "01a2d645-5e0f-7f28-ba57-3d389efbf48a",
    data: { slug: "mig-21mf" },
    title: "MiG-21MF",
    imageUrl: placeholderImage("MiG-21MF"),
    description: "Multirole MiG-21 with a more powerful engine, widely exported.",
    root: false,
    milestones: {
      "first-flight": on("1969-01-01"),
      "service-entry": on("1970-01-01"),
    },
  },
  {
    // Has neither a development start nor a first flight.
    id: "01a2d645-5e10-7cb0-a43e-d03cb170bc77",
    data: { slug: "mig-21bis" },
    title: "MiG-21bis",
    imageUrl: placeholderImage("MiG-21bis"),
    description: "Final and most numerous production version of the MiG-21.",
    root: false,
    milestones: {
      "service-entry": on("1972-01-01"),
    },
  },
  {
    id: "01a2d645-5e11-7059-80b8-1a744b943bc2",
    data: { slug: "f-4" },
    title: "McDonnell Douglas F-4 Phantom II",
    imageUrl: placeholderImage("McDonnell Douglas F-4 Phantom II"),
    description: "American twin-engine fighter-bomber, first flown for the US Navy.",
    milestones: {
      "development-start": on("1953-01-01"),
      "first-flight": on("1958-05-27"),
      "service-entry": on("1960-12-30"),
      retired: on("1996-01-01"),
    },
  },
  {
    id: "01a2d645-5e12-7b81-9169-64f0b9f066aa",
    data: { slug: "f-4e" },
    title: "F-4E Phantom II",
    imageUrl: placeholderImage("F-4E Phantom II"),
    description: "Version of the F-4 with an internal gun, shaped by combat over Vietnam.",
    root: false,
    milestones: {
      "first-flight": on("1967-06-30"),
      "service-entry": on("1967-10-01"),
    },
  },
  {
    id: "01a2d645-5e13-7153-90b6-cae0c1b3581a",
    data: { slug: "tu-16" },
    title: "Tupolev Tu-16",
    imageUrl: placeholderImage("Tupolev Tu-16"),
    description: "Soviet twin-jet strategic bomber.",
    milestones: {
      "development-start": on("1948-01-01"),
      "first-flight": on("1952-04-27"),
      "service-entry": on("1954-01-01"),
      retired: on("1993-01-01"),
    },
  },
  {
    id: "01a2d645-5e14-7ade-833a-60fca02d9c55",
    data: { slug: "tu-104" },
    title: "Tupolev Tu-104",
    imageUrl: placeholderImage("Tupolev Tu-104"),
    description: "Soviet jet airliner derived from the Tu-16 bomber.",
    milestones: {
      "first-flight": on("1955-06-17"),
      "service-entry": on("1956-09-15"),
      retired: on("1986-01-01"),
    },
  },
  {
    id: "01a2d645-5e15-7dbf-8c5f-d70378d3e1a1",
    data: { slug: "tu-95" },
    title: "Tupolev Tu-95",
    imageUrl: placeholderImage("Tupolev Tu-95"),
    description: "Soviet four-engine turboprop strategic bomber.",
    milestones: {
      "first-flight": on("1952-11-12"),
      "service-entry": on("1956-01-01"),
    },
  },
  {
    id: "01a2d645-5e16-7191-9619-d63f51fa0297",
    data: { slug: "comet" },
    title: "de Havilland Comet",
    imageUrl: placeholderImage("de Havilland Comet"),
    description: "The world's first commercial jet airliner.",
    milestones: {
      "development-start": on("1946-01-01"),
      "first-flight": on("1949-07-27"),
      "service-entry": on("1952-05-02"),
      retired: on("1997-01-01"),
    },
  },
  {
    id: "01a2d645-5e17-7115-9aa7-5b83156d87a4",
    data: { slug: "concorde" },
    title: "Concorde",
    imageUrl: placeholderImage("Concorde"),
    description: "Anglo-French supersonic airliner.",
    milestones: {
      "development-start": on("1962-11-29"),
      "first-flight": on("1969-03-02"),
      "service-entry": on("1976-01-21"),
      retired: on("2003-10-24"),
    },
  },
  {
    id: "01a2d645-5e18-7cfc-b040-7676cb83dacd",
    data: { slug: "tu-144" },
    title: "Tupolev Tu-144",
    imageUrl: placeholderImage("Tupolev Tu-144"),
    description: "Soviet supersonic airliner, the first to fly.",
    milestones: {
      "first-flight": on("1968-12-31"),
      "service-entry": on("1977-11-01"),
      retired: on("1978-06-01"),
    },
  },
];

/**
 * The sample Items' Tags, by slug: each Item's manufacturer, as it was known when the type first
 * flew, and its role. Kept apart from the Items to insert so each can grow on its own.
 */
const sampleTagsBySlug: Readonly<Record<string, Tags>> = {
  spitfire: { manufacturer: ["Supermarine"], role: ["military"] },
  "spitfire-mk-ix": { manufacturer: ["Supermarine"], role: ["military"] },
  "spitfire-mk-xiv": { manufacturer: ["Supermarine"], role: ["military"] },
  "spitfire-f-24": { manufacturer: ["Supermarine"], role: ["military"] },
  seafire: { manufacturer: ["Supermarine"], role: ["military"] },
  "seafire-f-xv": { manufacturer: ["Supermarine"], role: ["military"] },
  "seafire-f-47": { manufacturer: ["Supermarine"], role: ["military"] },
  hurricane: { manufacturer: ["Hawker"], role: ["military"] },
  "bf-109": { manufacturer: ["Messerschmitt"], role: ["military"] },
  "miles-m52": { manufacturer: ["Miles"], role: ["research"] },
  "mig-15": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "f-86": { manufacturer: ["North American"], role: ["military"] },
  "mig-21": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "mig-21f-13": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "mig-21pf": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "mig-21mf": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "mig-21bis": { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  "f-4": { manufacturer: ["McDonnell Douglas"], role: ["military"] },
  "f-4e": { manufacturer: ["McDonnell Douglas"], role: ["military"] },
  "tu-16": { manufacturer: ["Tupolev"], role: ["military"] },
  "tu-104": { manufacturer: ["Tupolev"], role: ["civil"] },
  "tu-95": { manufacturer: ["Tupolev"], role: ["military"] },
  comet: { manufacturer: ["de Havilland"], role: ["civil"] },
  // Built jointly, so it has both manufacturers (#31 draws it in each of their Sections).
  concorde: { manufacturer: ["BAC", "Sud Aviation"], role: ["civil"] },
  "tu-144": { manufacturer: ["Tupolev"], role: ["civil"] },
};

/** The sample Items as stored and served, each with `root` and `tags` written out. */
export const sampleItems: readonly Item<SampleMilestoneKind, SampleItemData>[] =
  sampleItemsToInsert.map((item) => {
    const tags = sampleTagsBySlug[item.data.slug];
    return insertItem(tags === undefined ? item : { ...item, tags });
  });

/** The Item with the given slug under `data`, or undefined if there is none. */
export function itemWithSlug<Kind extends string>(
  items: readonly Item<Kind, SampleItemData>[],
  slug: string,
): Item<Kind, SampleItemData> | undefined {
  return items.find((each) => each.data?.slug === slug);
}

/**
 * A Relation as a dataset author writes it: like a DatasetRelation, but naming its Items by slug,
 * for readability.
 */
interface RelationToInsert {
  readonly fromSlug: string;
  readonly toSlug: string;
  readonly kind: string;
}

/**
 * Turns a Relation naming its Items by slug into the Relation the dev server stores, which refers
 * to them by id. An unknown slug stops the server at startup.
 */
function relationWithIds(relation: RelationToInsert): DatasetRelation {
  function idOf(slug: string): string {
    const item = itemWithSlug(sampleItems, slug);
    if (item === undefined) throw new Error(`sample Relation names unknown slug "${slug}"`);
    return item.id;
  }
  return { from: idOf(relation.fromSlug), to: idOf(relation.toSlug), kind: relation.kind };
}

const sampleRelationsToInsert: readonly RelationToInsert[] = [
  { fromSlug: "spitfire-mk-ix", toSlug: "spitfire", kind: "variant-of" },
  { fromSlug: "spitfire-mk-xiv", toSlug: "spitfire", kind: "variant-of" },
  { fromSlug: "spitfire-f-24", toSlug: "spitfire", kind: "variant-of" },
  { fromSlug: "seafire", toSlug: "spitfire", kind: "variant-of" },
  { fromSlug: "seafire-f-xv", toSlug: "seafire", kind: "variant-of" },
  { fromSlug: "seafire-f-47", toSlug: "seafire", kind: "variant-of" },
  { fromSlug: "mig-21f-13", toSlug: "mig-21", kind: "variant-of" },
  { fromSlug: "mig-21pf", toSlug: "mig-21", kind: "variant-of" },
  { fromSlug: "mig-21mf", toSlug: "mig-21", kind: "variant-of" },
  { fromSlug: "mig-21bis", toSlug: "mig-21", kind: "variant-of" },
  { fromSlug: "f-4e", toSlug: "f-4", kind: "variant-of" },
  // The Tu-104 airliner is a type of its own, derived from the Tu-16 bomber.
  { fromSlug: "tu-104", toSlug: "tu-16", kind: "derived-from" },
];

/** The sample Relations as stored, referring to Items by their ids. */
export const sampleRelations: readonly DatasetRelation[] =
  sampleRelationsToInsert.map(relationWithIds);

/**
 * The Items served, with Milestones of the declared kinds `Kind`, and the Relations between them.
 * Each Item is stored with `root` written out, and served as stored. An Item with a slug under
 * `data` can be looked up by it.
 */
export interface Dataset<Kind extends string = string> {
  readonly items: readonly Item<Kind, SampleItemData>[];
  readonly relations: readonly DatasetRelation[];
}

export const sampleDataset: Dataset<SampleMilestoneKind> = {
  items: sampleItems,
  relations: sampleRelations,
};
