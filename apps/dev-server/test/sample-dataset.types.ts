// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. The sample Items to insert are typed as these
// are, so the dataset is checked when it is written (ADR-0003).
import type { Item } from "@chronographia/core";
import type { Dataset, ItemToInsert, SampleMilestoneKind } from "../src/server.ts";

const fields = {
  id: "0195f6a2-4c00-7000-8000-000000000000",
  title: "X",
  imageUrl: "",
  description: "",
  data: { slug: "x" },
};

export const placedByServiceEntry: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  root: false,
  milestones: { "service-entry": { date: "1972-01-01" } },
};

// An Item to insert may leave `root` out on a Lineage Root: it is written out when the Item is inserted
// (ADR-0004).
export const rootLeftOut: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  milestones: { "first-flight": { date: "1955-02-14" } },
};

// An Item to insert may give its Tags, or leave them out to have none: `tags` is written out as
// `{}` when the Item is inserted (ADR-0004).
export const withTags: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  tags: { manufacturer: ["Mikoyan-Gurevich"], role: ["military"] },
  milestones: { "first-flight": { date: "1955-02-14" } },
};

// Every sample Item carries its slug under `data`, for the dev page's URLs.
// @ts-expect-error `data` with the slug is required.
export const slugLeftOut: ItemToInsert<SampleMilestoneKind> = {
  id: fields.id,
  title: fields.title,
  imageUrl: fields.imageUrl,
  description: fields.description,
  milestones: { "first-flight": { date: "1955-02-14" } },
};

export const slugBesideLibraryKeys: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  milestones: { "first-flight": { date: "1955-02-14" } },
  // @ts-expect-error The slug is a host key, so it goes under `data`.
  slug: "x",
};

export const noMilestone: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error Every Item has at least one Milestone.
  milestones: {},
};

export const undeclaredKind: ItemToInsert<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error "rollout" is not one of the dataset's Milestone kinds.
  milestones: { "first-flight": { date: "1955-02-14" }, rollout: { date: "1954-12-01" } },
};

// A stored dataset is not made of Items to insert: each of its Items has `root` and `tags` written
// out.
export const storedWithoutRoot: Dataset<SampleMilestoneKind> = {
  // @ts-expect-error A stored Item always carries `root`.
  items: [rootLeftOut],
  relations: [],
};

export const stored: Dataset<SampleMilestoneKind> = {
  items: [{ ...rootLeftOut, root: true, tags: {} } satisfies Item<SampleMilestoneKind>],
  relations: [],
};
