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

export const sampleItems: readonly Item[] = [
  {
    id: "spitfire",
    title: "Supermarine Spitfire",
    imageUrl: placeholderImage("Supermarine Spitfire"),
    description: "British single-seat fighter of the Second World War.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1936-03-05"),
      "service-entry": on("1938-08-04"),
      retired: on("1961-01-01"),
    },
  },
  {
    id: "seafire",
    title: "Supermarine Seafire",
    imageUrl: placeholderImage("Supermarine Seafire"),
    description: "Naval version of the Spitfire, adapted for carrier operations.",
    milestones: {
      "first-flight": on("1942-01-01"),
      "service-entry": on("1942-06-01"),
      retired: on("1954-01-01"),
    },
  },
  {
    id: "hurricane",
    title: "Hawker Hurricane",
    imageUrl: placeholderImage("Hawker Hurricane"),
    description: "British fighter that bore much of the Battle of Britain.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1935-11-06"),
      "service-entry": on("1937-12-01"),
      retired: on("1947-01-01"),
    },
  },
  {
    id: "bf-109",
    title: "Messerschmitt Bf 109",
    imageUrl: placeholderImage("Messerschmitt Bf 109"),
    description: "German fighter built in greater numbers than any other.",
    milestones: {
      "development-start": on("1934-01-01"),
      "first-flight": on("1935-05-29"),
      "service-entry": on("1937-02-01"),
      retired: on("1965-12-27"),
    },
  },
  {
    // Never flew, so only its development start can place it.
    id: "miles-m52",
    title: "Miles M.52",
    imageUrl: placeholderImage("Miles M.52"),
    description: "British supersonic research aircraft, cancelled in 1946 before it flew.",
    milestones: {
      "development-start": on("1943-01-01"),
    },
  },
  {
    id: "mig-15",
    title: "MiG-15",
    imageUrl: placeholderImage("MiG-15"),
    description: "Soviet swept-wing jet fighter that met the F-86 over Korea.",
    milestones: {
      "first-flight": on("1947-12-30"),
      "service-entry": on("1949-01-01"),
    },
  },
  {
    id: "f-86",
    title: "North American F-86 Sabre",
    imageUrl: placeholderImage("North American F-86 Sabre"),
    description: "American swept-wing jet fighter of the Korean War.",
    milestones: {
      "first-flight": on("1947-10-01"),
      "service-entry": on("1949-02-01"),
    },
  },
  {
    id: "mig-21",
    title: "MiG-21",
    imageUrl: placeholderImage("MiG-21"),
    description: "Soviet delta-wing supersonic fighter, built in dozens of versions.",
    milestones: {
      "development-start": on("1953-01-01"),
      "first-flight": on("1955-02-14"),
      "service-entry": on("1959-01-01"),
    },
  },
  {
    // Neither a development start nor a first flight is given, so the dev page's Placement
    // Milestones cannot place it and it is not drawn.
    id: "mig-21bis",
    title: "MiG-21bis",
    imageUrl: placeholderImage("MiG-21bis"),
    description: "Final and most numerous production version of the MiG-21.",
    milestones: {
      "service-entry": on("1972-01-01"),
    },
  },
  {
    id: "f-4",
    title: "McDonnell Douglas F-4 Phantom II",
    imageUrl: placeholderImage("McDonnell Douglas F-4 Phantom II"),
    description: "American twin-engine fighter-bomber, first flown for the US Navy.",
    milestones: {
      "development-start": on("1953-01-01"),
      "first-flight": on("1958-05-27"),
      "service-entry": on("1960-12-30"),
      retired: on("1996-01-01"),
    },
  },
  {
    id: "f-4e",
    title: "F-4E Phantom II",
    imageUrl: placeholderImage("F-4E Phantom II"),
    description: "Version of the F-4 with an internal gun, shaped by combat over Vietnam.",
    milestones: {
      "first-flight": on("1967-06-30"),
      "service-entry": on("1967-10-01"),
    },
  },
  {
    id: "tu-16",
    title: "Tupolev Tu-16",
    imageUrl: placeholderImage("Tupolev Tu-16"),
    description: "Soviet twin-jet strategic bomber.",
    milestones: {
      "development-start": on("1948-01-01"),
      "first-flight": on("1952-04-27"),
      "service-entry": on("1954-01-01"),
      retired: on("1993-01-01"),
    },
  },
  {
    id: "tu-104",
    title: "Tupolev Tu-104",
    imageUrl: placeholderImage("Tupolev Tu-104"),
    description: "Soviet jet airliner derived from the Tu-16 bomber.",
    milestones: {
      "first-flight": on("1955-06-17"),
      "service-entry": on("1956-09-15"),
      retired: on("1986-01-01"),
    },
  },
  {
    id: "tu-95",
    title: "Tupolev Tu-95",
    imageUrl: placeholderImage("Tupolev Tu-95"),
    description: "Soviet four-engine turboprop strategic bomber.",
    milestones: {
      "first-flight": on("1952-11-12"),
      "service-entry": on("1956-01-01"),
    },
  },
  {
    id: "comet",
    title: "de Havilland Comet",
    imageUrl: placeholderImage("de Havilland Comet"),
    description: "The world's first commercial jet airliner.",
    milestones: {
      "development-start": on("1946-01-01"),
      "first-flight": on("1949-07-27"),
      "service-entry": on("1952-05-02"),
      retired: on("1997-01-01"),
    },
  },
  {
    id: "concorde",
    title: "Concorde",
    imageUrl: placeholderImage("Concorde"),
    description: "Anglo-French supersonic airliner.",
    milestones: {
      "development-start": on("1962-11-29"),
      "first-flight": on("1969-03-02"),
      "service-entry": on("1976-01-21"),
      retired: on("2003-10-24"),
    },
  },
  {
    id: "tu-144",
    title: "Tupolev Tu-144",
    imageUrl: placeholderImage("Tupolev Tu-144"),
    description: "Soviet supersonic airliner, the first to fly.",
    milestones: {
      "first-flight": on("1968-12-31"),
      "service-entry": on("1977-11-01"),
      retired: on("1978-06-01"),
    },
  },
];
