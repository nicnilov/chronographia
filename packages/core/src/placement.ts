import type { Item } from "./item.ts";

/**
 * Where an Item sits on the Timeline, in milliseconds since the epoch: the date of its
 * Placement Milestone, the first Milestone it has from `placementMilestones`.
 *
 * Returns undefined when the Item has none of the listed Milestones, or when that Milestone's
 * date cannot be read. There is no fallback to a later listed Milestone in that case: only the
 * first one the Item has decides where it sits.
 *
 * The Timeline places Items with it, and a Data Source that answers windowed requests can use
 * it to pick the Items within a window by the same rules.
 */
export function placementTime(
  item: Item,
  placementMilestones: readonly string[],
): number | undefined {
  // Object.hasOwn, so a name like "constructor" cannot match a built-in property.
  const placement = placementMilestones
    .map((name) => (Object.hasOwn(item.milestones, name) ? item.milestones[name] : undefined))
    .find((milestone) => milestone !== undefined);
  if (placement === undefined) return undefined;
  const placementMs = Date.parse(placement.date);
  return Number.isFinite(placementMs) ? placementMs : undefined;
}
