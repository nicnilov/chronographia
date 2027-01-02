/**
 * A point in time in an Item's history.
 *
 * For now this is a plain calendar date; precision and uncertainty will be added later.
 */
export interface HistoricalDate {
  /** A calendar date in ISO 8601 form, such as "1955-02-14". */
  readonly date: string;
}

/**
 * An Item's Milestones, keyed by Milestone kind. The kinds (such as "first-flight") are chosen by
 * whoever supplies the data and declared on the Timeline as `milestoneKinds` (ADR-0003).
 *
 * Given the union of declared kinds, it admits at least one of those kinds and no others. With the
 * default, `string`, it admits any kinds.
 */
export type Milestones<Kind extends string = string> = string extends Kind
  ? Readonly<Record<string, HistoricalDate>>
  : {
      readonly [K in Kind]: { readonly [P in K]: HistoricalDate } & {
        readonly [P in Kind]?: HistoricalDate;
      };
    }[Kind];

/**
 * An Item's Tags: for each Tag key, such as "manufacturer", the values the Item has for it, such
 * as `["Supermarine"]`. One key can have several values, as for an aircraft built jointly. What a
 * key or value means is the data author's decision; the library only compares values for
 * equality.
 */
export type Tags = Readonly<Record<string, readonly string[]>>;

/**
 * One entry in the history being shown, such as an aircraft model. `Kind` is the union of the
 * Milestone kinds declared on the Timeline, and `Data` the type of the host's own keys, carried
 * under `data`.
 *
 * Every top-level key is the library's. A host's own keys go under `data` (ADR-0005).
 */
export interface Item<Kind extends string = string, Data = unknown> {
  /**
   * Identifies the Item. It is opaque: the library never parses, orders or derives meaning from
   * it, and only compares ids for equality. A host whose keys are numbers turns them into
   * strings.
   */
  readonly id: string;
  readonly title: string;
  readonly imageUrl: string;
  /** A short description, shown with the Item on the Timeline. */
  readonly description: string;
  /** At least one Milestone, each of a declared kind (ADR-0003). */
  readonly milestones: Milestones<Kind>;
  /**
   * `true` for a Lineage Root, which the Main View shows, and `false` for an Item that is only a
   * member of another Lineage. Always written out, on a Root too: the Item schema has no implicit
   * keys (ADR-0004).
   */
  readonly root: boolean;
  /**
   * The Tags classifying the Item, such as manufacturer and role. Always written out, as `{}` on an
   * Item with none (ADR-0004). A Timeline grouped by a Tag key draws the Item in the Section of
   * its value for that key.
   */
  readonly tags: Tags;
  /**
   * The host's own keys, of the host's own type. The library carries them through unchanged, to
   * the Card renderer for one, and never reads them (ADR-0005).
   */
  readonly data?: Data;
}
