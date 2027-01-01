import type { HistoricalDate, Item } from "@chronographia/core";

// A small sample aviation dataset of real aircraft. Dates are plain calendar dates for now;
// where only the year or month is known, the first day of it stands in until Historical
// Dates gain a precision. Later tickets add Tags and Item Details, and serve Relations.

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
 * An Item as a dataset author writes it, with Milestones of the declared kinds `Kind`. `root` may
 * be left out on a Lineage Root: `insertItem` writes it out as `true` when the Item is inserted
 * (ADR-0004). Give `root: false` for an Item that is only a member of another Lineage.
 */
export type ItemToInsert<Kind extends string = string> = Omit<Item<Kind>, "root"> & {
  readonly root?: boolean;
};

/**
 * Inserts an Item to insert as the Item the dev server stores and serves, with `root` always
 * written out: an Item to insert that leaves it out is a Lineage Root (ADR-0004). This is the only
 * place `root` defaults to `true`; the server serves Items as stored and never fills it in per
 * request.
 */
function insertItem<Kind extends string>(item: ItemToInsert<Kind>): Item<Kind> {
  return { ...item, root: item.root ?? true };
}

/**
 * A Relation as the dev server holds it: `from` relates to `to` as `kind` says. For a Lineage
 * Relation such as variant-of, `from` is the member and `to` the Item it derives from, so a
 * Lineage grows from a Root along Relations that point to it. Relations are not served yet.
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
    id: "spitfire",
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
    id: "spitfire-mk-ix",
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
    id: "spitfire-mk-xiv",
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
    id: "spitfire-f-24",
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
    id: "seafire",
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
    id: "seafire-f-xv",
    title: "Seafire F Mk XV",
    imageUrl: placeholderImage("Seafire F Mk XV"),
    description: "Griffon-engined Seafire, too late for the war against Japan.",
    root: false,
    milestones: {
      "first-flight": on("1944-01-01"),
    },
  },
  {
    id: "seafire-f-47",
    title: "Seafire F Mk 47",
    imageUrl: placeholderImage("Seafire F Mk 47"),
    description: "The final Seafire, with folding wings and contra-rotating propellers.",
    root: false,
    milestones: {
      "first-flight": on("1946-01-01"),
    },
  },
  {
    id: "hurricane",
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
    id: "bf-109",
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
    id: "miles-m52",
    title: "Miles M.52",
    imageUrl: placeholderImage("Miles M.52"),
    description: "British supersonic research aircraft, cancelled in 1946 before it flew.",
    milestones: {
      "development-start": on("1943-01-01"),
    },
  },
  {
    id: "mig-15",
    title: "MiG-15",
    imageUrl: placeholderImage("MiG-15"),
    description: "Soviet swept-wing jet fighter that met the F-86 over Korea.",
    milestones: {
      "first-flight": on("1947-12-30"),
      "service-entry": on("1949-01-01"),
    },
  },
  {
    id: "f-86",
    title: "North American F-86 Sabre",
    imageUrl: placeholderImage("North American F-86 Sabre"),
    description: "American swept-wing jet fighter of the Korean War.",
    milestones: {
      "first-flight": on("1947-10-01"),
      "service-entry": on("1949-02-01"),
    },
  },
  {
    id: "mig-21",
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
    id: "mig-21f-13",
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
    id: "mig-21pf",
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
    id: "mig-21mf",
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
    id: "mig-21bis",
    title: "MiG-21bis",
    imageUrl: placeholderImage("MiG-21bis"),
    description: "Final and most numerous production version of the MiG-21.",
    root: false,
    milestones: {
      "service-entry": on("1972-01-01"),
    },
  },
  {
    id: "f-4",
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
    id: "f-4e",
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
    id: "tu-16",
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
    id: "tu-104",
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
    id: "tu-95",
    title: "Tupolev Tu-95",
    imageUrl: placeholderImage("Tupolev Tu-95"),
    description: "Soviet four-engine turboprop strategic bomber.",
    milestones: {
      "first-flight": on("1952-11-12"),
      "service-entry": on("1956-01-01"),
    },
  },
  {
    id: "comet",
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
    id: "concorde",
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
    id: "tu-144",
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

/** The sample Items as stored and served, each with `root` written out. */
export const sampleItems: readonly Item<SampleMilestoneKind>[] =
  sampleItemsToInsert.map(insertItem);

export const sampleRelations: readonly DatasetRelation[] = [
  { from: "spitfire-mk-ix", to: "spitfire", kind: "variant-of" },
  { from: "spitfire-mk-xiv", to: "spitfire", kind: "variant-of" },
  { from: "spitfire-f-24", to: "spitfire", kind: "variant-of" },
  { from: "seafire", to: "spitfire", kind: "variant-of" },
  { from: "seafire-f-xv", to: "seafire", kind: "variant-of" },
  { from: "seafire-f-47", to: "seafire", kind: "variant-of" },
  { from: "mig-21f-13", to: "mig-21", kind: "variant-of" },
  { from: "mig-21pf", to: "mig-21", kind: "variant-of" },
  { from: "mig-21mf", to: "mig-21", kind: "variant-of" },
  { from: "mig-21bis", to: "mig-21", kind: "variant-of" },
  { from: "f-4e", to: "f-4", kind: "variant-of" },
  // The Tu-104 airliner is a type of its own, derived from the Tu-16 bomber.
  { from: "tu-104", to: "tu-16", kind: "derived-from" },
];

/**
 * The Items served, with Milestones of the declared kinds `Kind`, and the Relations between them.
 * Each Item is stored with `root` written out, and served as stored.
 */
export interface Dataset<Kind extends string = string> {
  readonly items: readonly Item<Kind>[];
  readonly relations: readonly DatasetRelation[];
}

export const sampleDataset: Dataset<SampleMilestoneKind> = {
  items: sampleItems,
  relations: sampleRelations,
};
