/**
 * A link from one Item to another, such as the Seafire being a variant-of the Spitfire. Its kind
 * says how they are connected and what its direction means, whatever order the two came in. Some
 * kinds, such as competitor, are symmetric and have no direction.
 */
export interface Relation {
  /** The id of the Item the Relation goes from. */
  readonly from: string;
  /** The id of the Item the Relation goes to. */
  readonly to: string;
  /**
   * How the two Items are connected, such as "variant-of", "influenced" or "competitor", chosen
   * by whoever supplies the data. The drawn connector carries it as a CSS class,
   * `chronographia-relation-<kind>`, so each kind can be styled.
   */
  readonly kind: string;
}
