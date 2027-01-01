// Type-level checks, run by `pnpm typecheck` rather than by Vitest: each `@ts-expect-error` fails
// the typecheck if the line below it stops being an error. They check the rule of ADR-0004: the
// Item schema is strict, so `root` is always written out.
import type { Item } from "@chronographia/core";

const fields = {
  id: "x",
  title: "X",
  imageUrl: "",
  description: "",
  milestones: { "first-flight": { date: "1955-02-14" } },
};

export const lineageRoot: Item = { ...fields, root: true };

export const memberOnly: Item = { ...fields, root: false };

// @ts-expect-error `root` is required, even on a Lineage Root.
export const rootLeftOut: Item = { ...fields };
