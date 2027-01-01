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

/**
 * Gives each extent a Tier, 0 being the top one, so that no two extents in the same Tier
 * overlap. Returns the Tiers in the order of `extents`. Relations play no part (#1, Layout).
 */
export type Stacking = (extents: readonly Extent[]) => number[];

/**
 * Takes the extents in time order, earliest start first (ties in the order given), and puts each
 * in the first Tier where it overlaps nothing already placed. Extents that only touch do not
 * overlap. The outcome depends only on the extents, so it stays the same while the Timeline
 * pans.
 */
export const firstFreeTier: Stacking = (extents) => {
  // Array sort is stable, so extents that start together keep the order given.
  const inTimeOrder = extents
    .map((extent, index) => ({ extent, index }))
    .sort((a, b) => a.extent.startMs - b.extent.startMs);

  const tiers = new Array<number>(extents.length).fill(0);
  /** Where the last extent placed in each Tier ends. */
  const tierEndsMs: number[] = [];
  for (const { extent, index } of inTimeOrder) {
    let tier = tierEndsMs.findIndex((endMs) => endMs <= extent.startMs);
    if (tier === -1) tier = tierEndsMs.length;
    tierEndsMs[tier] = extent.endMs;
    tiers[index] = tier;
  }
  return tiers;
};
