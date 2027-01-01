// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. The sample entries are typed as these
// are, so the dataset is checked when it is written (ADR-0003).
import type { Item } from "@chronographia/core";
import type { Dataset, DatasetEntry, SampleMilestoneKind } from "../src/server.ts";

const fields = { id: "x", title: "X", imageUrl: "", description: "" };

export const placedByServiceEntry: DatasetEntry<SampleMilestoneKind> = {
  ...fields,
  root: false,
  milestones: { "service-entry": { date: "1972-01-01" } },
};

// An entry may leave `root` out on a Lineage Root: it is written out when the entry is added
// (ADR-0004).
export const rootLeftOut: DatasetEntry<SampleMilestoneKind> = {
  ...fields,
  milestones: { "first-flight": { date: "1955-02-14" } },
};

export const noMilestone: DatasetEntry<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error Every Item has at least one Milestone.
  milestones: {},
};

export const undeclaredKind: DatasetEntry<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error "rollout" is not one of the dataset's Milestone kinds.
  milestones: { "first-flight": { date: "1955-02-14" }, rollout: { date: "1954-12-01" } },
};

// A stored dataset is not made of entries: each of its Items has `root` written out.
export const storedWithoutRoot: Dataset<SampleMilestoneKind> = {
  // @ts-expect-error A stored Item always carries `root`.
  items: [rootLeftOut],
  relations: [],
};

export const stored: Dataset<SampleMilestoneKind> = {
  items: [{ ...rootLeftOut, root: true } satisfies Item<SampleMilestoneKind>],
  relations: [],
};
