/**
 * How Items are stacked inside a Thread. The spec leaves the algorithm open (#1, Further
 * Notes), so it sits behind this seam and can be replaced without touching how Items are
 * measured and drawn.
 */

/**
 * The stretch along the time axis that a drawn Item's box covers, from where its box starts to
 * where it ends, in milliseconds at the current zoom.
 */
export interface Extent {
  readonly startMs: number;
  readonly endMs: number;
}

/** An extent already given a Tier. */
export interface TieredExtent {
  readonly extent: Extent;
  readonly tier: number;
}

/**
 * Gives each extent a Tier, 0 being the top one, so that no two extents in the same Tier
 * overlap, leaving the `placed` extents in the Tiers they were given. Returns the Tiers in the
 * order of `extents`. Relations play no part (#1, Layout).
 */
export type Stacking = (extents: readonly Extent[], placed?: readonly TieredExtent[]) => number[];

/** Whether two extents overlap. Extents that only touch do not. */
function overlap(a: Extent, b: Extent): boolean {
  return a.startMs < b.endMs && b.startMs < a.endMs;
}

/**
 * Takes the extents in time order, earliest start first (ties in the order given), and puts each
 * in the first Tier where it overlaps nothing already placed, the `placed` extents included.
 * Extents that only touch do not overlap. The outcome depends only on the extents, so it stays
 * the same while the Timeline pans.
 */
export const firstFreeTier: Stacking = (extents, placed = []) => {
  // Array sort is stable, so extents that start together keep the order given.
  const inTimeOrder = extents
    .map((extent, index) => ({ extent, index }))
    .sort((a, b) => a.extent.startMs - b.extent.startMs);

  /** The extents in each Tier so far. */
  const tierExtents: Extent[][] = [];
  function addToTier(tier: number, extent: Extent): void {
    const inTier = tierExtents[tier] ?? [];
    inTier.push(extent);
    tierExtents[tier] = inTier;
  }
  for (const { extent, tier } of placed) addToTier(tier, extent);
  const tiers = new Array<number>(extents.length).fill(0);
  for (const { extent, index } of inTimeOrder) {
    let tier = 0;
    while (tierExtents[tier]?.some((other) => overlap(other, extent))) tier++;
    addToTier(tier, extent);
    tiers[index] = tier;
  }
  return tiers;
};
