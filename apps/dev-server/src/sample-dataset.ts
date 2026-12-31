import type { HistoricalDate, Item } from "@chronographia/core";

// A small sample aviation dataset of real aircraft. Dates are plain calendar dates for now;
// where only the year or month is known, the first day of it stands in until Historical
// Dates gain a precision. Later tickets add Relations, Tags, `root` flags, Item Details and
// Lineages.

function on(date: string): HistoricalDate {
  return { date };
}

function placeholderImage(title: string): string {
  return `https://placehold.co/320x200?text=${encodeURIComponent(title)}`;
}

function item(id: string, title: string, description: string, milestones: Item["milestones"]): Item {
  return { id, title, imageUrl: placeholderImage(title), description, milestones };
}

export const sampleItems: readonly Item[] = [
  item("spitfire", "Supermarine Spitfire", "British single-seat fighter of the Second World War.", {
    "development-start": on("1934-01-01"),
    "first-flight": on("1936-03-05"),
    "service-entry": on("1938-08-04"),
    retired: on("1961-01-01"),
  }),
  item("seafire", "Supermarine Seafire", "Naval version of the Spitfire, adapted for carrier operations.", {
    "first-flight": on("1942-01-01"),
    "service-entry": on("1942-06-01"),
    retired: on("1954-01-01"),
  }),
  item("hurricane", "Hawker Hurricane", "British fighter that bore much of the Battle of Britain.", {
    "development-start": on("1934-01-01"),
    "first-flight": on("1935-11-06"),
    "service-entry": on("1937-12-01"),
    retired: on("1947-01-01"),
  }),
  item("bf-109", "Messerschmitt Bf 109", "German fighter built in greater numbers than any other.", {
    "development-start": on("1934-01-01"),
    "first-flight": on("1935-05-29"),
    "service-entry": on("1937-02-01"),
    retired: on("1965-12-27"),
  }),
  item("mig-15", "MiG-15", "Soviet swept-wing jet fighter that met the F-86 over Korea.", {
    "first-flight": on("1947-12-30"),
    "service-entry": on("1949-01-01"),
  }),
  item("f-86", "North American F-86 Sabre", "American swept-wing jet fighter of the Korean War.", {
    "first-flight": on("1947-10-01"),
    "service-entry": on("1949-02-01"),
  }),
  item("mig-21", "MiG-21", "Soviet delta-wing supersonic fighter, built in dozens of versions.", {
    "development-start": on("1953-01-01"),
    "first-flight": on("1955-02-14"),
    "service-entry": on("1959-01-01"),
  }),
  item("mig-21bis", "MiG-21bis", "Final and most numerous production version of the MiG-21.", {
    "service-entry": on("1972-01-01"),
  }),
  item("f-4", "McDonnell Douglas F-4 Phantom II", "American twin-engine fighter-bomber, first flown for the US Navy.", {
    "development-start": on("1953-01-01"),
    "first-flight": on("1958-05-27"),
    "service-entry": on("1960-12-30"),
    retired: on("1996-01-01"),
  }),
  item("f-4e", "F-4E Phantom II", "Version of the F-4 with an internal gun, shaped by combat over Vietnam.", {
    "first-flight": on("1967-06-30"),
    "service-entry": on("1967-10-01"),
  }),
  item("tu-16", "Tupolev Tu-16", "Soviet twin-jet strategic bomber.", {
    "development-start": on("1948-01-01"),
    "first-flight": on("1952-04-27"),
    "service-entry": on("1954-01-01"),
    retired: on("1993-01-01"),
  }),
  item("tu-104", "Tupolev Tu-104", "Soviet jet airliner derived from the Tu-16 bomber.", {
    "first-flight": on("1955-06-17"),
    "service-entry": on("1956-09-15"),
    retired: on("1986-01-01"),
  }),
  item("tu-95", "Tupolev Tu-95", "Soviet four-engine turboprop strategic bomber.", {
    "first-flight": on("1952-11-12"),
    "service-entry": on("1956-01-01"),
  }),
  item("comet", "de Havilland Comet", "The world's first commercial jet airliner.", {
    "development-start": on("1946-01-01"),
    "first-flight": on("1949-07-27"),
    "service-entry": on("1952-05-02"),
    retired: on("1997-01-01"),
  }),
  item("concorde", "Concorde", "Anglo-French supersonic airliner.", {
    "development-start": on("1962-11-29"),
    "first-flight": on("1969-03-02"),
    "service-entry": on("1976-01-21"),
    retired: on("2003-10-24"),
  }),
  item("tu-144", "Tupolev Tu-144", "Soviet supersonic airliner, the first to fly.", {
    "first-flight": on("1968-12-31"),
    "service-entry": on("1977-11-01"),
    retired: on("1978-06-01"),
  }),
];
