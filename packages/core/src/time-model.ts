import type { HistoricalDate } from "./item.ts";

/** A labelled mark on the axis, at a point in time. */
export interface AxisTick {
  readonly timeMs: number;
  readonly label: string;
}

/**
 * How the Timeline reads dates and divides time into units. Items, layout and the visible
 * range only see points in time as numbers on one linear scale; turning dates into those
 * numbers and choosing where the axis is marked is the Time Model's job, so another model
 * can replace the calendar one without touching them.
 */
export interface TimeModel {
  /** Where a Historical Date sits on the time scale, or undefined if it cannot be read. */
  timeOf(date: HistoricalDate): number | undefined;
  /** Where a moment sits on the time scale, or undefined if it is not a valid date. */
  timeOfInstant(instant: Date): number | undefined;
  /** The axis ticks from `startMs` to `endMs`, both included, in order. */
  ticksWithin(startMs: number, endMs: number): AxisTick[];
}

/** The time at which a calendar day begins (UTC), in milliseconds. */
function startOfDay(year: number, monthIndex: number, day: number): number {
  const date = new Date(0);
  // setUTCFullYear, unlike Date.UTC and the Date constructor, does not map years 0–99 onto
  // 1900–1999.
  date.setUTCFullYear(year, monthIndex, day);
  return date.getTime();
}

/** A calendar date in ISO 8601 form: "1955", "1955-02" or "1955-02-14". */
const isoCalendarDate = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/**
 * The calendar Time Model: milliseconds since 1970-01-01 UTC, as JS Date counts them, with
 * the axis marked at the start of every year.
 */
export const calendarTimeModel: TimeModel = {
  timeOf({ date }) {
    const match = isoCalendarDate.exec(date);
    if (!match) return undefined;
    const year = Number(match[1]);
    const month = match[2] === undefined ? 1 : Number(match[2]);
    const day = match[3] === undefined ? 1 : Number(match[3]);
    const timeMs = startOfDay(year, month - 1, day);
    // setUTCFullYear rolls an out-of-range month or day over (1938-13-45 into 1939), so
    // only a date that reads back the same is valid.
    const check = new Date(timeMs);
    const valid =
      check.getUTCFullYear() === year &&
      check.getUTCMonth() === month - 1 &&
      check.getUTCDate() === day;
    return valid ? timeMs : undefined;
  },
  timeOfInstant(instant) {
    const timeMs = instant.getTime();
    return Number.isFinite(timeMs) ? timeMs : undefined;
  },
  ticksWithin(startMs, endMs) {
    const ticks: AxisTick[] = [];
    let year = new Date(startMs).getUTCFullYear();
    if (startOfDay(year, 0, 1) < startMs) year += 1;
    for (let timeMs = startOfDay(year, 0, 1); timeMs <= endMs; ) {
      ticks.push({ timeMs, label: String(year) });
      year += 1;
      timeMs = startOfDay(year, 0, 1);
    }
    return ticks;
  },
};
