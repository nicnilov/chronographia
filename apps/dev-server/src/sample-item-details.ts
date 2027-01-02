import type { ItemDetails, ItemDetailsImage } from "@chronographia/core";
// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import {
  type Dataset,
  type SampleMilestoneKind,
  itemWithSlug,
  sampleDataset,
  sampleItems,
} from "./sample-dataset.ts";

// The sample Items' Item Details: their long descriptions and extra images, which are not part of
// the loaded Items. The dev server serves them separately, one Item at a time, as a Card opens.
// They are kept apart from the Items themselves, keyed by slug for readability, and stored by id.

/** An extra image of a sample Item: a placeholder showing its caption. */
function image(caption: string): ItemDetailsImage {
  return { url: `https://placehold.co/480x300?text=${encodeURIComponent(caption)}`, caption };
}

/** Item Details as a dataset author writes them, naming their Item by slug. */
interface ItemDetailsToInsert extends ItemDetails {
  readonly slug: string;
}

const sampleItemDetailsToInsert: readonly ItemDetailsToInsert[] = [
  {
    slug: "spitfire",
    longDescription:
      "Designed by R. J. Mitchell at Supermarine, the Spitfire grew out of his Schneider Trophy racing seaplanes. Its thin elliptical wing gave it a high top speed and a tight turn, and it was developed through more than twenty marks, from the Merlin-engined fighters of the Battle of Britain to the Griffon-engined versions that served into the 1950s.",
    images: [image("Spitfire Mk I in flight"), image("Spitfire cockpit")],
  },
  {
    slug: "spitfire-mk-ix",
    longDescription:
      "An interim type that became one of the most produced marks: a Mk V airframe with the two-stage supercharged Merlin 61, which restored the Spitfire's edge over the Focke-Wulf Fw 190 at altitude.",
    images: [image("Spitfire Mk IX")],
  },
  {
    slug: "spitfire-mk-xiv",
    longDescription:
      "The first Griffon-engined Spitfire to enter large-scale service. Its five-bladed propeller and lengthened nose set it apart, and its speed at low level made it one of the few fighters able to catch the V-1.",
    images: [image("Spitfire Mk XIV")],
  },
  {
    slug: "spitfire-f-24",
    longDescription:
      "The last of the Spitfire line, with a redesigned, stronger wing and a larger tail. It served with the Royal Air Force and in Hong Kong into the 1950s.",
    images: [],
  },
  {
    slug: "seafire",
    longDescription:
      "The Fleet Air Arm's navalised Spitfire, with an arrester hook and, in later versions, folding wings. Its narrow undercarriage made deck landings hard, but it gave the Royal Navy a fast carrier fighter.",
    images: [image("Seafire on a carrier deck")],
  },
  {
    slug: "seafire-f-xv",
    longDescription:
      "A Griffon-engined Seafire, too late for the Second World War, that equipped Fleet Air Arm squadrons in the years after it.",
    images: [],
  },
  {
    slug: "seafire-f-47",
    longDescription:
      "The final Seafire, with contra-rotating propellers and power-folding wings. It flew ground-attack sorties in Malaya and over Korea.",
    images: [image("Seafire F.47 with wings folded")],
  },
  {
    slug: "hurricane",
    longDescription:
      "Sydney Camm's Hurricane was the RAF's first monoplane fighter to pass 300 mph. Simpler and tougher than the Spitfire, it shot down more aircraft in the Battle of Britain than all other defences combined.",
    images: [image("Hurricane Mk I"), image("Hurricane fabric-covered fuselage")],
  },
  {
    slug: "bf-109",
    longDescription:
      "Willy Messerschmitt's Bf 109 was one of the first modern monoplane fighters, with an enclosed cockpit and retractable undercarriage. It was built in greater numbers than any other fighter in history.",
    images: [image("Bf 109 E")],
  },
  {
    slug: "miles-m52",
    longDescription:
      "A secret British project for a supersonic research aircraft, with a thin straight wing and an all-moving tailplane. It was cancelled in 1946 before it flew, though a scale model later went supersonic.",
    images: [],
  },
  {
    slug: "mig-15",
    longDescription:
      "A swept-wing jet fighter powered by a Soviet copy of the Rolls-Royce Nene. Its appearance over Korea in 1950 came as a shock to United Nations air forces.",
    images: [image("MiG-15 in Korean War markings")],
  },
  {
    slug: "f-86",
    longDescription:
      "North American's swept-wing Sabre, the United States' answer to the MiG-15 in the skies over Korea, and one of the most widely used Western fighters of the 1950s.",
    images: [image("F-86 Sabre")],
  },
  {
    slug: "mig-21",
    longDescription:
      "A light delta-winged interceptor built in greater numbers than any other supersonic jet. It served with dozens of air forces across more than sixty years, through a long line of versions.",
    images: [image("MiG-21 on the flight line"), image("MiG-21 delta wing from above")],
  },
  {
    slug: "f-4",
    longDescription:
      "McDonnell's twin-engined Phantom II began as a fleet defence fighter for the US Navy and became the standard fighter of the US Air Force and Marine Corps as well.",
    images: [image("F-4 Phantom II")],
  },
  {
    slug: "tu-16",
    longDescription:
      "Tupolev's first swept-wing jet bomber. Its wing and engines were reused in the Tu-104 airliner, and it stayed in Chinese production as the Xian H-6.",
    images: [image("Tu-16 bomber")],
  },
  {
    slug: "tu-104",
    longDescription:
      "The Soviet Union's first jet airliner, built on the wing and engines of the Tu-16 bomber. For a while in 1956 it was the only jet airliner in regular service.",
    images: [image("Tu-104 at an airport")],
  },
  {
    slug: "concorde",
    longDescription:
      "The Anglo-French supersonic airliner, flown by British Airways and Air France for 27 years at twice the speed of sound.",
    images: [image("Concorde taking off")],
  },
];

/**
 * Turns Item Details naming their Item by slug into the entry the dev server stores, keyed by the
 * Item's id. An unknown slug stops the server at startup.
 */
function itemDetailsWithId({ slug, ...details }: ItemDetailsToInsert): [string, ItemDetails] {
  const item = itemWithSlug(sampleItems, slug);
  if (item === undefined) throw new Error(`sample Item Details name unknown slug "${slug}"`);
  return [item.id, details];
}

/** The sample Item Details as stored, keyed by the id of their Item. */
export const sampleItemDetails: Readonly<Record<string, ItemDetails>> = Object.fromEntries(
  sampleItemDetailsToInsert.map(itemDetailsWithId),
);

/**
 * The sample dataset together with its Item Details: what the dev server serves by default. It is
 * kept apart from `sample-dataset.ts` so parallel tickets can extend the sample dataset without
 * conflicts.
 */
export const sampleDatasetWithItemDetails: Dataset<SampleMilestoneKind> = {
  ...sampleDataset,
  itemDetails: sampleItemDetails,
};
