/**
 * How Items are stacked inside a Thread. The spec leaves the algorithm open (#1, Further
 * Notes), so it sits behind this seam and can be replaced without touching how Items are
 * measured and drawn.
 *
 * An extent is the stretch along the time axis that a drawn Item's box covers, from where its
 * box starts to where it ends, in milliseconds at the current zoom.
 */
import type { IntervalMs } from "./interval.ts";

/** An extent already given a Tier. */
export interface TieredExtent {
  readonly extent: IntervalMs;
  readonly tier: number;
}

/**
 * Gives each extent a Tier, 0 being the top one, so that no two extents in the same Tier
 * overlap, leaving the `alreadyTiered` extents in the Tiers they were given. Returns the Tiers in
 * the order of `extents`. Relations play no part (#1, Layout).
 */
export type Stacking = (
  extents: readonly IntervalMs[],
  alreadyTiered: readonly TieredExtent[],
) => number[];

/**
 * The extents in one Tier, none overlapping another, sorted by start and then by end. Sorted so,
 * their ends never decrease either: an extent that started no later and ended later than
 * another would overlap it.
 */
type TierExtents = IntervalMs[];

/** Where `extent` goes in `tier` to keep it sorted by start and then by end. */
function insertionIndex(tier: TierExtents, extent: IntervalMs): number {
  let low = 0;
  let high = tier.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const other = tier[middle] as IntervalMs;
    const before =
      other.startMs < extent.startMs ||
      (other.startMs === extent.startMs && other.endMs <= extent.endMs);
    if (before) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Whether `extent` overlaps any extent in `tier`. Extents that only touch do not. Only those
 * starting before `extent` ends can overlap it, and of those, since their ends never decrease,
 * the last one ends latest: it overlaps exactly when it ends after `extent` starts.
 */
function overlapsTier(tier: TierExtents, extent: IntervalMs): boolean {
  let low = 0;
  let high = tier.length;
  // The number of extents in the Tier that start before `extent` ends.
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((tier[middle] as IntervalMs).startMs < extent.endMs) low = middle + 1;
    else high = middle;
  }
  const lastStartingBefore = tier[low - 1];
  return lastStartingBefore !== undefined && lastStartingBefore.endMs > extent.startMs;
}

/**
 * Takes the extents in time order, earliest start first (ties in the order given), and puts each
 * in the first Tier where it overlaps nothing already there, the `alreadyTiered` extents
 * included. Extents that only touch do not overlap.
 *
 * With nothing already tiered, the outcome depends only on the extents, so it stays the same
 * while the Timeline pans. With extents already tiered, as when a Thread's Items load window by
 * window, it also depends on those, and so on the order the windows loaded in.
 */
export const firstFreeTier: Stacking = (extents, alreadyTiered) => {
  // Array sort is stable, so extents that start together keep the order given.
  const inTimeOrder = extents
    .map((extent, index) => ({ extent, index }))
    .sort((a, b) => a.extent.startMs - b.extent.startMs);

  const tierExtents: TierExtents[] = [];
  function addToTier(tier: number, extent: IntervalMs): void {
    const inTier = tierExtents[tier] ?? [];
    inTier.splice(insertionIndex(inTier, extent), 0, extent);
    tierExtents[tier] = inTier;
  }
  for (const { extent, tier } of alreadyTiered) addToTier(tier, extent);
  const tiers = new Array<number>(extents.length).fill(0);
  for (const { extent, index } of inTimeOrder) {
    let tier = 0;
    while (overlapsTier(tierExtents[tier] ?? [], extent)) tier++;
    addToTier(tier, extent);
    tiers[index] = tier;
  }
  return tiers;
};
