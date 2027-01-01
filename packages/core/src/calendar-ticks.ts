/*
 * Axis ticks for the calendar Time Model.
 *
 * The way steps are chosen borrows ideas from vis-timeline's TimeStep
 * (https://github.com/visjs/vis-timeline, lib/timeline/TimeStep.js, copyright Almende B.V. and
 * the vis.js contributors, dual-licensed under Apache-2.0 and MIT):
 * - a fixed ladder of round steps in each calendar unit (1, 2 and 5 years, 1, 3 and 6 months,
 *   1, 2 and 5 days, and so on), from which the finest step whose labels fit is taken;
 * - day steps that start again at the 1st of every month, so the same days are marked in each
 *   month as the viewer pans;
 * - a second row of major labels naming the larger unit the minor ticks fall in (the year above
 *   a row of months), with no major row once the minor labels are whole years.
 * The code is our own; none of vis-timeline's is copied.
 */
import type { AxisTick, AxisTicks, LabelsFit } from "./time-model.ts";

/** The time at which a calendar day begins (UTC), in milliseconds. */
export function startOfDay(year: number, monthIndex: number, day: number): number {
  const date = new Date(0);
  // setUTCFullYear, unlike Date.UTC and the Date constructor, does not map years 0–99 onto
  // 1900–1999.
  date.setUTCFullYear(year, monthIndex, day);
  return date.getTime();
}

const secondMs = 1000;
const minuteMs = 60 * secondMs;
const hourMs = 60 * minuteMs;
const dayMs = 24 * hourMs;

const monthNames = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface CalendarDate {
  readonly year: number;
  readonly monthIndex: number;
  readonly day: number;
}

function calendarDateAt(timeMs: number): CalendarDate {
  const date = new Date(timeMs);
  return { year: date.getUTCFullYear(), monthIndex: date.getUTCMonth(), day: date.getUTCDate() };
}

function daysInMonth(year: number, monthIndex: number): number {
  return Math.round(
    (startOfDay(year, monthIndex + 1, 1) - startOfDay(year, monthIndex, 1)) / dayMs,
  );
}

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

/** "14 Feb 1955". */
function dayLabel(timeMs: number): string {
  const { year, monthIndex, day } = calendarDateAt(timeMs);
  return `${day} ${monthNames[monthIndex]} ${year}`;
}

/** "08:30", or "08:30:05" with seconds. */
function clockLabel(timeMs: number, withSeconds: boolean): string {
  const date = new Date(timeMs);
  const hoursMinutes = `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`;
  return withSeconds ? `${hoursMinutes}:${twoDigits(date.getUTCSeconds())}` : hoursMinutes;
}

/** The larger unit that major ticks mark, for steps finer than a year. */
interface MajorUnit {
  /** The least time between the starts of two consecutive units. */
  readonly minSpacingMs: number;
  /** The longest label, in characters, given how long the stretch's year labels are. */
  longestLabel(yearLength: number): number;
  /** When the unit containing `timeMs` starts. */
  startOf(timeMs: number): number;
  /** When the unit after the one starting at `unitStartMs` starts. */
  next(unitStartMs: number): number;
  label(unitStartMs: number): string;
}

const yearUnit: MajorUnit = {
  minSpacingMs: 365 * dayMs,
  longestLabel: (yearLength) => yearLength,
  startOf: (timeMs) => startOfDay(calendarDateAt(timeMs).year, 0, 1),
  next: (unitStartMs) => startOfDay(calendarDateAt(unitStartMs).year + 1, 0, 1),
  label: (unitStartMs) => String(calendarDateAt(unitStartMs).year),
};

const monthUnit: MajorUnit = {
  minSpacingMs: 28 * dayMs,
  // "Feb 1955"
  longestLabel: (yearLength) => 4 + yearLength,
  startOf(timeMs) {
    const { year, monthIndex } = calendarDateAt(timeMs);
    return startOfDay(year, monthIndex, 1);
  },
  next(unitStartMs) {
    const { year, monthIndex } = calendarDateAt(unitStartMs);
    return startOfDay(year, monthIndex + 1, 1);
  },
  label(unitStartMs) {
    const { year, monthIndex } = calendarDateAt(unitStartMs);
    return `${monthNames[monthIndex]} ${year}`;
  },
};

/** Days, seconds and the like, which are all the same length in UTC. */
function fixedUnit(
  lengthMs: number,
  longestLabel: (yearLength: number) => number,
  label: (unitStartMs: number) => string,
): MajorUnit {
  return {
    minSpacingMs: lengthMs,
    longestLabel,
    startOf: (timeMs) => Math.floor(timeMs / lengthMs) * lengthMs,
    next: (unitStartMs) => unitStartMs + lengthMs,
    label,
  };
}

// "14 Feb 1955"
const dayUnit = fixedUnit(dayMs, (yearLength) => 7 + yearLength, dayLabel);
// "14 Feb 1955 08:30:05"
const secondUnit = fixedUnit(
  secondMs,
  (yearLength) => 16 + yearLength,
  (unitStartMs) => `${dayLabel(unitStartMs)} ${clockLabel(unitStartMs, true)}`,
);

/** One rung of the ladder of steps. */
interface Step {
  /** The least time between two consecutive minor ticks. */
  readonly minSpacingMs: number;
  /** The longest minor label, in characters, given how long the stretch's year labels are. */
  longestLabel(yearLength: number): number;
  minorTicks(startMs: number, endMs: number): AxisTick[];
  readonly major?: MajorUnit;
}

/** A step of a whole number of milliseconds that divides a day, so ticks align with days. */
function fixedStep(
  stepMs: number,
  labelLength: number,
  label: (timeMs: number) => string,
  major: MajorUnit,
): Step {
  return {
    minSpacingMs: stepMs,
    longestLabel: () => labelLength,
    minorTicks(startMs, endMs) {
      const ticks: AxisTick[] = [];
      for (let timeMs = Math.ceil(startMs / stepMs) * stepMs; timeMs <= endMs; timeMs += stepMs)
        ticks.push({ timeMs, label: label(timeMs) });
      return ticks;
    },
    major,
  };
}

/** Marks days 1, 1 + days, 1 + 2 × days and so on in every month. */
function dayStep(days: number): Step {
  return {
    // A month's last tick is left out when the next month starts fewer than `days` days
    // after it, so ticks are never closer than that.
    minSpacingMs: days * dayMs,
    // "14"
    longestLabel: () => 2,
    minorTicks(startMs, endMs) {
      const ticks: AxisTick[] = [];
      let { year, monthIndex } = calendarDateAt(startMs);
      while (startOfDay(year, monthIndex, 1) <= endMs) {
        const monthDays = daysInMonth(year, monthIndex);
        for (let day = 1; day + days - 1 <= monthDays; day += days) {
          const timeMs = startOfDay(year, monthIndex, day);
          if (timeMs > endMs) break;
          if (timeMs >= startMs) ticks.push({ timeMs, label: String(day) });
        }
        // startOfDay rolls month 12 over into January of the next year.
        ({ year, monthIndex } = calendarDateAt(startOfDay(year, monthIndex + 1, 1)));
      }
      return ticks;
    },
    major: monthUnit,
  };
}

/** The least number of days in `months` consecutive months, for the steps that divide 12. */
const minDaysInMonths: Readonly<Record<number, number>> = { 1: 28, 2: 59, 3: 89, 6: 181 };

/** Marks every month whose index is a multiple of `months`: January, April, July... for 3. */
function monthStep(months: number): Step {
  return {
    minSpacingMs: (minDaysInMonths[months] ?? 28 * months) * dayMs,
    // "Feb"
    longestLabel: () => 3,
    minorTicks(startMs, endMs) {
      const ticks: AxisTick[] = [];
      const start = calendarDateAt(startMs);
      let year = start.year;
      let monthIndex = Math.floor(start.monthIndex / months) * months;
      for (;;) {
        const timeMs = startOfDay(year, monthIndex, 1);
        if (timeMs > endMs) break;
        if (timeMs >= startMs) ticks.push({ timeMs, label: monthNames[monthIndex] ?? "" });
        monthIndex += months;
        if (monthIndex >= 12) {
          monthIndex -= 12;
          year += 1;
        }
      }
      return ticks;
    },
    major: yearUnit,
  };
}

/** Marks every year that is a multiple of `years`: centuries for 100, decades for 10. */
function yearStep(years: number): Step {
  return {
    minSpacingMs: years * 365 * dayMs,
    longestLabel: (yearLength) => yearLength,
    minorTicks(startMs, endMs) {
      const ticks: AxisTick[] = [];
      for (
        let year = Math.floor(calendarDateAt(startMs).year / years) * years;
        startOfDay(year, 0, 1) <= endMs;
        year += years
      ) {
        const timeMs = startOfDay(year, 0, 1);
        if (timeMs >= startMs) ticks.push({ timeMs, label: String(year) });
      }
      return ticks;
    },
  };
}

const millisecondLabel = (timeMs: number) =>
  `.${String(((timeMs % secondMs) + secondMs) % secondMs).padStart(3, "0")}`;
const secondLabel = (timeMs: number) => clockLabel(timeMs, true);
const minuteLabel = (timeMs: number) => clockLabel(timeMs, false);

/** The steps finer than a year, from the finest. */
const stepsFinerThanAYear: readonly Step[] = [
  // ".250"
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500].map((ms) =>
    fixedStep(ms, 4, millisecondLabel, secondUnit),
  ),
  // "08:30:05"
  ...[1, 2, 5, 10, 15, 30].map((s) => fixedStep(s * secondMs, 8, secondLabel, dayUnit)),
  // "08:30"
  ...[1, 2, 5, 10, 15, 30].map((m) => fixedStep(m * minuteMs, 5, minuteLabel, dayUnit)),
  ...[1, 2, 3, 6, 12].map((h) => fixedStep(h * hourMs, 5, minuteLabel, dayUnit)),
  ...[1, 2, 5, 10].map(dayStep),
  ...[1, 2, 3, 6].map(monthStep),
];

/**
 * Past this, no year step is tried: it is far beyond any range JS Date can hold (about 275,000
 * years either side of 1970).
 */
const largestYearStep = 1e7;

/** Every step from the finest: those finer than a year, then 1, 2, 5, 10, 20, 50... years. */
function* steps(): Generator<Step> {
  yield* stepsFinerThanAYear;
  for (let scale = 1; scale <= largestYearStep; scale *= 10)
    for (const multiple of [1, 2, 5]) yield yearStep(multiple * scale);
}

function majorTicks(unit: MajorUnit, startMs: number, endMs: number): AxisTick[] {
  const ticks: AxisTick[] = [];
  for (let timeMs = unit.startOf(startMs); timeMs <= endMs; timeMs = unit.next(timeMs))
    ticks.push({ timeMs, label: unit.label(timeMs) });
  return ticks;
}

/** The calendar Time Model's axis ticks from `startMs` to `endMs`. */
export function calendarTicks(startMs: number, endMs: number, labelsFit: LabelsFit): AxisTicks {
  const yearLength = Math.max(
    String(calendarDateAt(startMs).year).length,
    String(calendarDateAt(endMs).year).length,
  );
  for (const step of steps()) {
    if (!labelsFit(step.minSpacingMs, step.longestLabel(yearLength))) continue;
    const { major } = step;
    if (major && !labelsFit(major.minSpacingMs, major.longestLabel(yearLength))) continue;
    return {
      minor: step.minorTicks(startMs, endMs),
      major: major ? majorTicks(major, startMs, endMs) : [],
    };
  }
  return { minor: [], major: [] };
}
