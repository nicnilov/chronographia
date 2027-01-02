import { startOfDay } from "./calendar.ts";
import { calendarTicks } from "./calendar-ticks.ts";
import type { HistoricalDate } from "./item.ts";

/**
 * A stretch of time the visible range is kept within, from its start to its end, in the calendar
 * Time Model's milliseconds (as JS Date counts them), the only Time Model so far.
 */
export interface TimeBoundsMs {
  readonly startMs: number;
  readonly endMs: number;
}

/** A labelled mark on the axis, at a point in time. */
export interface AxisTick {
  readonly timeMs: number;
  readonly label: string;
}

/**
 * The axis ticks for a stretch of time, at one step. Minor ticks mark every step; major ticks
 * mark the start of each larger unit and name it, giving the minor labels their context (the
 * year above a row of months, say). Steps of a year or more need no context and have no major
 * ticks.
 */
export interface AxisTicks {
  /** Every step from the start of the stretch to its end, both included, in order. */
  readonly minor: readonly AxisTick[];
  /**
   * The start of each larger unit, in order. The first is the start of the unit the stretch
   * begins in, which may lie before the stretch, so that stretch can be labelled too. Only
   * the time the Time Model can hold is marked: at the calendar model's limits, that first unit
   * may start before JS Date can hold it, and the major ticks then begin at the next one.
   */
  readonly major: readonly AxisTick[];
}

/**
 * Whether labels up to `longestLabelChars` characters long stay readable on ticks that are at
 * least `spacingMs` apart. The axis answers it, as only the axis knows its width and font.
 *
 * `labelSample` is a label of the widest shape the unit can produce, so the axis can measure
 * the real rendered width (font family, size, weight, style, letter-spacing and text
 * transform) instead of estimating it from the character count. It is optional so a custom
 * Time Model written against the two-argument form keeps working.
 */
export type LabelsFit = (
  spacingMs: number,
  longestLabelChars: number,
  labelSample?: string,
) => boolean;

/**
 * How the Timeline reads dates and divides time into units. Items, layout and the visible
 * range only see points in time as numbers on one linear scale; turning dates into those
 * numbers and choosing where the axis is marked is the Time Model's job, so another model
 * can replace the calendar one without touching them.
 */
export interface TimeModel {
  /** The stretch of time the model can show: no Timeline's visible range goes beyond it. */
  readonly supportedRange: TimeBoundsMs;
  /** Where a Historical Date sits on the time scale, or undefined if it cannot be read. */
  timeOf(date: HistoricalDate): number | undefined;
  /** Where a moment sits on the time scale, or undefined if it is not a valid date. */
  timeOfInstant(instant: Date): number | undefined;
  /**
   * The axis ticks from `startMs` to `endMs`, at the finest step whose minor and major labels
   * both fit.
   */
  ticksWithin(startMs: number, endMs: number, labelsFit: LabelsFit): AxisTicks;
}

/** A calendar date in ISO 8601 form: "1955", "1955-02" or "1955-02-14". */
const isoCalendarDate = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/**
 * The calendar Time Model's supported time range: the whole calendar years JS Date can hold, from
 * the start of year -271820 to the end of year 275759 (UTC), 8,639,977,881,600,000 ms either side
 * of 1970. JS Date itself holds 8.64e15 ms either side, but its first and last years are only
 * partly within that, and a unit that began before its earliest moment, such as the month of
 * April -271821, could not be named.
 */
const calendarSupportedRange: TimeBoundsMs = {
  startMs: -8_639_977_881_600_000,
  endMs: 8_639_977_881_600_000,
};

/**
 * The calendar Time Model: milliseconds since 1970-01-01 UTC, as JS Date counts them, with
 * the axis marked in centuries and decades down to days and milliseconds as the zoom allows.
 */
export const calendarTimeModel: TimeModel = {
  supportedRange: calendarSupportedRange,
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
  ticksWithin: calendarTicks,
};
