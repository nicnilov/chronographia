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
 * An Item's Milestones, keyed by name. The names (such as "first-flight") are chosen by
 * whoever supplies the data, not by the library.
 */
export type Milestones = Readonly<Record<string, HistoricalDate>>;

/** One entry in the history being shown, such as an aircraft model. */
export interface Item {
  readonly id: string;
  readonly title: string;
  readonly imageUrl: string;
  /** A short description, shown with the Item on the Timeline. */
  readonly description: string;
  readonly milestones: Milestones;
}
