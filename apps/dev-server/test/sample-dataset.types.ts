// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. The sample Items are typed as these
// are, so the dataset is checked when it is written (ADR-0003).
import type { DatasetItem, SampleMilestoneKind } from "../src/sample-dataset.ts";

const fields = { id: "x", title: "X", imageUrl: "", description: "" };

export const placedByServiceEntry: DatasetItem<SampleMilestoneKind> = {
  ...fields,
  root: false,
  milestones: { "service-entry": { date: "1972-01-01" } },
};

export const noMilestone: DatasetItem<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error Every Item has at least one Milestone.
  milestones: {},
};

export const undeclaredKind: DatasetItem<SampleMilestoneKind> = {
  ...fields,
  // @ts-expect-error "rollout" is not one of the dataset's Milestone kinds.
  milestones: { "first-flight": { date: "1955-02-14" }, rollout: { date: "1954-12-01" } },
};
