/** The time at which a calendar day begins (UTC), in milliseconds. */
export function startOfDay(year: number, monthIndex: number, day: number): number {
  const date = new Date(0);
  // setUTCFullYear, unlike Date.UTC and the Date constructor, does not map years 0–99 onto
  // 1900–1999.
  date.setUTCFullYear(year, monthIndex, day);
  return date.getTime();
}
