/*
 * Axis ticks for the calendar Time Model.
 *
 * The way steps are chosen borrows ideas from vis-timeline's TimeStep
 * (https://github.com/visjs/vis-timeline, lib/timeline/TimeStep.js, copyright Almende B.V. and
 * the vis.js contributors, dual-licensed under Apache-2.0 and MIT):
 * - a fixed ladder of round steps in each calendar unit (1, 2 and 5 years, 1, 3 and 6 months,
 *   1, 2 and 5 days, and so on), from which the finest step whose labels fit is taken;
 * - day steps that start again at the 1st of every month, so the same days are marked in each
 *   month as the viewer pans. Ours never mark a month's last day, except at the 1-day step, as it
 *   sits a single day before the next 1st; a step's labels must fit its shortest gap, such as
 *   the 3 days from 26 February to 1 March at the 5-day step;
 * - a second row of major labels naming the larger unit the minor ticks fall in (the year above
 *   a row of months), with no major row once the minor labels are whole years.
 * The code is our own; none of vis-timeline's is copied.
 */
import { startOfDay } from "./calendar.ts";
import type { AxisTick, AxisTicks, LabelsFit } from "./time-model.ts";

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

const daysInCommonYearMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Worked out by the Gregorian rules JS Date follows, rather than from the dates themselves, as
 * JS Date cannot hold the whole of its first and last months.
 */
function daysInMonth(year: number, monthIndex: number): number {
  const leapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return monthIndex === 1 && leapYear ? 29 : (daysInCommonYearMonth[monthIndex] ?? 31);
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

/**
 * Time divided into consecutive units: years, quarters, 5-day stretches of a month, 2-hour
 * stretches of a day and so on. Minor ticks mark the start of each unit of a step; major ticks
 * the start of each larger unit.
 */
interface Unit {
  /** The least time between the starts of two consecutive units. */
  readonly minSpacingMs: number;
  /** The longest label, in characters, given how long the stretch's year labels are. */
  longestLabelChars(yearLabelChars: number): number;
  /** A label of the widest shape the unit can produce, for measuring its rendered width. */
  labelSample(yearLabelChars: number): string;
  /** When the unit containing `timeMs` starts. */
  startOf(timeMs: number): number;
  /** When the unit after the one starting at `unitStartMs` starts. */
  next(unitStartMs: number): number;
  label(unitStartMs: number): string;
}

/** One rung of the ladder of steps, with the larger unit its major ticks mark, if any. */
interface Step extends Unit {
  readonly major?: Unit;
}

/** Every `years` years from year 0: centuries for 100, decades for 10. */
function yearUnit(years: number): Unit {
  const startOfYear = (year: number) => startOfDay(year, 0, 1);
  return {
    minSpacingMs: years * 365 * dayMs,
    longestLabelChars: (yearLabelChars) => yearLabelChars,
    labelSample: (yearLabelChars) => "8".repeat(yearLabelChars),
    startOf: (timeMs) => startOfYear(Math.floor(calendarDateAt(timeMs).year / years) * years),
    next: (unitStartMs) => startOfYear(calendarDateAt(unitStartMs).year + years),
    label: (unitStartMs) => String(calendarDateAt(unitStartMs).year),
  };
}

/** The steps in months that divide a year. */
type MonthsInStep = 1 | 2 | 3 | 6;

/** The least number of days in that many consecutive months. */
const minDaysInMonths: Readonly<Record<MonthsInStep, number>> = { 1: 28, 2: 59, 3: 89, 6: 181 };

/** Every `months` months from January: January, April, July and October for 3. */
function monthUnit(
  months: MonthsInStep,
  longestLabelChars: (yearLabelChars: number) => number,
  label: (unitStartMs: number) => string,
  labelSample: (yearLabelChars: number) => string,
): Unit {
  return {
    minSpacingMs: minDaysInMonths[months] * dayMs,
    longestLabelChars,
    labelSample,
    startOf(timeMs) {
      const { year, monthIndex } = calendarDateAt(timeMs);
      return startOfDay(year, Math.floor(monthIndex / months) * months, 1);
    },
    next(unitStartMs) {
      const { year, monthIndex } = calendarDateAt(unitStartMs);
      // startOfDay rolls a month index past 11 over into the next year.
      return startOfDay(year, monthIndex + months, 1);
    },
    label,
  };
}

/** Days, seconds and the like, which are all the same length in UTC. */
function fixedUnit(
  lengthMs: number,
  longestLabelChars: (yearLabelChars: number) => number,
  label: (unitStartMs: number) => string,
  labelSample: (yearLabelChars: number) => string,
): Unit {
  return {
    minSpacingMs: lengthMs,
    longestLabelChars,
    labelSample,
    startOf: (timeMs) => Math.floor(timeMs / lengthMs) * lengthMs,
    next: (unitStartMs) => unitStartMs + lengthMs,
    label,
  };
}

const years = yearUnit(1);
// "Feb 1955"
const months = monthUnit(
  1,
  (yearLabelChars) => 4 + yearLabelChars,
  (unitStartMs) => {
    const { year, monthIndex } = calendarDateAt(unitStartMs);
    return `${monthNames[monthIndex]} ${year}`;
  },
  (yearLabelChars) => `Sep ${"8".repeat(yearLabelChars)}`,
);
// "14 Feb 1955"
const days = fixedUnit(
  dayMs,
  (yearLabelChars) => 7 + yearLabelChars,
  dayLabel,
  (yearLabelChars) => `88 Sep ${"8".repeat(yearLabelChars)}`,
);
// "14 Feb 1955 08:30:05"
const seconds = fixedUnit(
  secondMs,
  (yearLabelChars) => 16 + yearLabelChars,
  (unitStartMs) => `${dayLabel(unitStartMs)} ${clockLabel(unitStartMs, true)}`,
  (yearLabelChars) => `88 Sep ${"8".repeat(yearLabelChars)} 88:88:88`,
);

/** A step of a whole number of milliseconds that divides a day, so ticks align with days. */
function fixedStep(
  stepMs: number,
  labelChars: number,
  label: (timeMs: number) => string,
  major: Unit,
  sample: string,
): Step {
  return {
    ...fixedUnit(
      stepMs,
      () => labelChars,
      label,
      () => sample,
    ),
    major,
  };
}

/** How many days a month can have: those of a common year, and 29 for a leap February. */
const possibleMonthLengths = [...new Set([...daysInCommonYearMonth, 29])];

/**
 * Marks days 1, 1 + `daysInStep`, 1 + 2 × `daysInStep` and so on in every month, but never a
 * month's last day, except at the 1-day step.
 */
function dayStep(daysInStep: number): Step {
  // A month's last day sits a single day before the next 1st, too close to it to be labelled,
  // so it is left out at every step but the 1-day one. Nothing else is: at the 5-day step a
  // February still marks the 26th, three days (or four) before the 1st of March.
  const lastMarkedDayForLength = (monthLength: number) =>
    daysInStep === 1 ? monthLength : 1 + Math.floor((monthLength - 2) / daysInStep) * daysInStep;
  const lastMarkedDayIn = (year: number, monthIndex: number) =>
    lastMarkedDayForLength(daysInMonth(year, monthIndex));
  // Within a month ticks are `daysInStep` apart; the gap from a month's last tick to the next
  // 1st can be shorter, and the labels must fit there too.
  const minSpacingDays = Math.min(
    daysInStep,
    ...possibleMonthLengths.map(
      (monthLength) => monthLength + 1 - lastMarkedDayForLength(monthLength),
    ),
  );
  return {
    minSpacingMs: minSpacingDays * dayMs,
    // "14"
    longestLabelChars: () => 2,
    labelSample: () => "88",
    startOf(timeMs) {
      const { year, monthIndex, day } = calendarDateAt(timeMs);
      const markedDay = 1 + Math.floor((day - 1) / daysInStep) * daysInStep;
      return startOfDay(year, monthIndex, Math.min(markedDay, lastMarkedDayIn(year, monthIndex)));
    },
    next(unitStartMs) {
      const { year, monthIndex, day } = calendarDateAt(unitStartMs);
      return day + daysInStep <= lastMarkedDayIn(year, monthIndex)
        ? startOfDay(year, monthIndex, day + daysInStep)
        : startOfDay(year, monthIndex + 1, 1);
    },
    label: (unitStartMs) => String(calendarDateAt(unitStartMs).day),
    major: months,
  };
}

/** Marks every month whose index is a multiple of `monthsInStep`: January, April, July... for 3. */
function monthStep(monthsInStep: MonthsInStep): Step {
  return {
    // "Feb"
    ...monthUnit(
      monthsInStep,
      () => 3,
      (unitStartMs) => monthNames[calendarDateAt(unitStartMs).monthIndex] ?? "",
      () => "Sep",
    ),
    major: years,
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
    fixedStep(ms, 4, millisecondLabel, seconds, ".888"),
  ),
  // "08:30:05"
  ...[1, 2, 5, 10, 15, 30].map((s) => fixedStep(s * secondMs, 8, secondLabel, days, "88:88:88")),
  // "08:30"
  ...[1, 2, 5, 10, 15, 30].map((m) => fixedStep(m * minuteMs, 5, minuteLabel, days, "88:88")),
  ...[1, 2, 3, 6, 12].map((h) => fixedStep(h * hourMs, 5, minuteLabel, days, "88:88")),
  ...[1, 2, 5, 10].map(dayStep),
  ...([1, 2, 3, 6] as const).map(monthStep),
];

/**
 * The longest year step tried. Its ticks, at multiples of it, still fall within the years JS
 * Date can hold (about 275,000 either side of 1970); longer steps would have next to none.
 */
const largestYearStep = 100_000;

/** Every step from the finest: those finer than a year, then 1, 2, 5, 10, 20, 50... years. */
function* steps(): Generator<Step> {
  yield* stepsFinerThanAYear;
  for (let scale = 1; scale <= largestYearStep; scale *= 10)
    for (const multiple of [1, 2, 5]) {
      if (multiple * scale > largestYearStep) return;
      yield yearUnit(multiple * scale);
    }
}

/** The earliest and latest moments JS Date can hold: 8.64e15 ms either side of 1970. */
const earliestMs = -8.64e15;
const latestMs = 8.64e15;

/**
 * The start of every unit from the one `startMs` falls in to the last that starts by `endMs`.
 * `startMs` and `endMs` must lie within what JS Date can hold.
 */
function unitStarts(unit: Unit, startMs: number, endMs: number): AxisTick[] {
  let timeMs = unit.startOf(startMs);
  // The unit the earliest moment falls in starts before JS Date can hold it, so its start
  // reads as NaN; the ticks then begin at the next unit. As no unit is shorter than
  // minSpacingMs, stepping by it lands in that next unit without passing over it.
  for (let probeMs = startMs; Number.isNaN(timeMs) && probeMs <= endMs; ) {
    probeMs += unit.minSpacingMs;
    timeMs = unit.startOf(probeMs);
  }
  const ticks: AxisTick[] = [];
  // A unit starting after the latest moment reads as NaN too, which ends the loop.
  for (; timeMs <= endMs; timeMs = unit.next(timeMs))
    ticks.push({ timeMs, label: unit.label(timeMs) });
  return ticks;
}

/** The calendar Time Model's axis ticks from `startMs` to `endMs`. */
export function calendarTicks(
  rangeStartMs: number,
  rangeEndMs: number,
  labelsFit: LabelsFit,
): AxisTicks {
  // Only the part of the stretch JS Date can hold is marked.
  const startMs = Math.max(rangeStartMs, earliestMs);
  const endMs = Math.min(rangeEndMs, latestMs);
  if (startMs > endMs) return { minor: [], major: [] };
  const yearLabelChars = Math.max(
    String(calendarDateAt(startMs).year).length,
    String(calendarDateAt(endMs).year).length,
  );
  const fits = (unit: Unit) =>
    labelsFit(
      unit.minSpacingMs,
      unit.longestLabelChars(yearLabelChars),
      unit.labelSample(yearLabelChars),
    );
  for (const step of steps()) {
    const { major } = step;
    if (!fits(step) || (major && !fits(major))) continue;
    return {
      minor: unitStarts(step, startMs, endMs).filter(({ timeMs }) => timeMs >= startMs),
      major: major ? unitStarts(major, startMs, endMs) : [],
    };
  }
  return { minor: [], major: [] };
}
