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
 * One entry in the history being shown, such as an aircraft model. `Kind` is the union of the
 * Milestone kinds declared on the Timeline.
 */
export interface Item<Kind extends string = string> {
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
}
