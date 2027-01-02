// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. They check the rule of ADR-0003.
import {
  createTimeline,
  type DataSource,
  type Item,
  placementTime,
  type TimelineOptions,
} from "@chronographia/core";

const milestoneKinds = ["development-start", "first-flight", "service-entry"] as const;
type Kind = (typeof milestoneKinds)[number];

const fields = { id: "x", title: "X", imageUrl: "", description: "", root: true };

export const placedByAnyDeclaredKind: Item<Kind>[] = [
  { ...fields, milestones: { "development-start": { date: "1953-01-01" } } },
  { ...fields, milestones: { "service-entry": { date: "1972-01-01" } } },
  {
    ...fields,
    milestones: { "first-flight": { date: "1955-02-14" }, "service-entry": { date: "1959-01-01" } },
  },
];

export const undeclaredKind: Item<Kind> = {
  ...fields,
  // @ts-expect-error "retired" is not a declared Milestone kind.
  milestones: { "first-flight": { date: "1955-02-14" }, retired: { date: "1990-01-01" } },
};

export const misspeltKind: Item<Kind> = {
  ...fields,
  // @ts-expect-error A misspelt kind is an undeclared kind.
  milestones: { "first-fligth": { date: "1955-02-14" } },
};

export const noMilestone: Item<Kind> = {
  ...fields,
  // @ts-expect-error Every Item has at least one Milestone.
  milestones: {},
};

declare const container: HTMLElement;
declare const servesDeclaredKinds: DataSource<"first-flight">;
declare const servesUndeclaredKinds: DataSource<"first-flight" | "retired">;
const range = { start: new Date("1930-01-01"), end: new Date("1975-01-01") };
const zoomBounds = { minDurationMs: 1, maxDurationMs: 2 };

// The declared kinds are inferred from `milestoneKinds`, and a Data Source serving only some of
// them fits.
createTimeline({
  container,
  dataSource: servesDeclaredKinds,
  milestoneKinds,
  visibleRange: range,
  zoomBounds,
});

createTimeline({
  container,
  // @ts-expect-error The Data Source serves "retired", which the Timeline does not declare.
  dataSource: servesUndeclaredKinds,
  milestoneKinds,
  visibleRange: range,
  zoomBounds,
});

declare const servesAnyKinds: DataSource<string>;
createTimeline({
  container,
  // @ts-expect-error A DataSource<string> does not promise declared kinds, so it must be typed
  // against them.
  dataSource: servesAnyKinds,
  milestoneKinds,
  visibleRange: range,
  zoomBounds,
});

export const options: TimelineOptions<Kind> = {
  container,
  dataSource: servesDeclaredKinds,
  // @ts-expect-error Only declared kinds can be listed.
  milestoneKinds: ["first-flight", "retired"],
  visibleRange: range,
  zoomBounds,
};

declare const aircraft: Item<Kind>;
placementTime(aircraft, milestoneKinds);
// @ts-expect-error Placement reads only the declared kinds.
placementTime(aircraft, ["first-flight", "retired"]);

// A Card renderer sees the Items' declared Milestone kinds.
export const renderCardWithDeclaredKinds: TimelineOptions<Kind>["renderCard"] = ({ item }) =>
  document.createTextNode(item.milestones["first-flight"]?.date ?? "");

export const renderCardWithUndeclaredKind: TimelineOptions<Kind>["renderCard"] = ({ item }) =>
  // @ts-expect-error "retired" is not a declared Milestone kind.
  document.createTextNode(item.milestones.retired?.date ?? "");

// Span definitions name declared kinds (ADR-0003).
createTimeline({
  container,
  dataSource: servesDeclaredKinds,
  milestoneKinds,
  spans: [{ start: "first-flight", end: "service-entry" }],
  visibleRange: range,
  zoomBounds,
});

createTimeline({
  container,
  dataSource: servesDeclaredKinds,
  milestoneKinds,
  // @ts-expect-error "retired" is not a declared Milestone kind.
  spans: [{ start: "service-entry", end: "retired" }],
  visibleRange: range,
  zoomBounds,
});
