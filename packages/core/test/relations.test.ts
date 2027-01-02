import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTimeline,
  type DataSource,
  type Item,
  type Relation,
  type ThreadRequest,
  type ThreadWindow,
  type Timeline,
  type TimelineOptions,
} from "@chronographia/core";

/**
 * A scripted fake Data Source: it records each request and leaves it pending until the test
 * answers it. It has no querying logic of its own.
 */
function scriptedDataSource() {
  const requests: { readonly request: ThreadRequest; respond(window: ThreadWindow): void }[] = [];
  const dataSource: DataSource = {
    loadThread(request) {
      return new Promise<ThreadWindow>((resolve) => {
        requests.push({ request, respond: resolve });
      });
    },
  };
  return {
    dataSource,
    requests,
    lastRequest() {
      const last = requests.at(-1);
      if (!last) throw new Error("No request reached the Data Source");
      return last;
    },
  };
}

/** Lets pending promise callbacks run. */
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** A Lineage Root with the given id, first flown on `date`; its other fields follow from the id. */
function item(id: string, date: string): Item {
  return {
    id,
    title: `Title of ${id}`,
    imageUrl: `https://example.test/${id}.png`,
    description: `Description of ${id}`,
    milestones: { "first-flight": { date } },
    root: true,
  };
}

// happy-dom does no layout, so the test lays the Timeline out at 730.5 px across the default
// range, 1930-01-01 to 1950-01-01, which spans 7305 days: one pixel to 10 days. Each Item's box
// is what the host's CSS would make it, 96 px wide, so it covers 960 days, and 60 px tall.
const widthPx = 730.5;
const itemWidthPx = 96;
const itemHeightPx = 60;

/** 2135 days after the range starts, at 213.5 px: its box overlaps the Spitfire's. */
const hurricane = item("hurricane", "1935-11-06");
/** 2255 days after the range starts, at 225.5 px. */
const spitfire = item("spitfire", "1936-03-05");
/** 4811 days after the range starts, at 481.1 px: its box is clear of the other two. */
const meteor = item("meteor", "1943-03-05");

const day = 24 * 60 * 60 * 1000;

let container: HTMLElement;
let timeline: Timeline | undefined;

/** Lays the Timeline out, with each Item's box at the height its Tier puts it. */
function layOut() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains("chronographia-item")) {
      const topPx = Number.parseFloat(this.style.top || "0");
      return new DOMRect(0, topPx, itemWidthPx, itemHeightPx);
    }
    return new DOMRect(0, 0, widthPx, 400);
  });
}

function mount(
  dataSource: DataSource,
  options: Pick<TimelineOptions, "relationCornerRadiusPx"> = {},
): Timeline {
  layOut();
  container = document.createElement("div");
  document.body.append(container);
  timeline = createTimeline({
    container,
    dataSource,
    milestoneKinds: ["first-flight"] as readonly string[],
    visibleRange: {
      start: new Date("1930-01-01T00:00:00Z"),
      end: new Date("1950-01-01T00:00:00Z"),
    },
    zoomBounds: { minDurationMs: day, maxDurationMs: 365_250 * day },
    ...options,
  });
  return timeline;
}

/** Mounts a Timeline and answers its first request with these Items and Relations. */
async function mountWith(
  items: readonly Item[],
  relations: readonly Relation[],
  options: Pick<TimelineOptions, "relationCornerRadiusPx"> = {},
) {
  const fake = scriptedDataSource();
  mount(fake.dataSource, options);
  fake.lastRequest().respond({ items, relations });
  await settle();
  return fake;
}

afterEach(() => {
  timeline?.destroy();
  timeline = undefined;
  container.remove();
  vi.restoreAllMocks();
});

function relationPaths(): SVGPathElement[] {
  return [...container.querySelectorAll<SVGPathElement>("path.chronographia-relation")];
}

type Point = readonly [x: number, y: number];

/**
 * The corner points of a path drawn with absolute M, H, V and L commands only, rounded to a
 * tenth of a pixel. Fails on any other command, such as a curve.
 */
function pathPoints(path: SVGPathElement | undefined): Point[] {
  const d = path?.getAttribute("d");
  if (!d) throw new Error("Expected a path with a d attribute");
  const tokens = d.match(/[A-Za-z]|-?[\d.]+(?:e-?\d+)?/g) ?? [];
  const points: Point[] = [];
  let x = 0;
  let y = 0;
  for (let index = 0; index < tokens.length; ) {
    const command = tokens[index++];
    const next = () => Number(tokens[index++]);
    if (command === "M" || command === "L") {
      x = next();
      y = next();
    } else if (command === "H") x = next();
    else if (command === "V") y = next();
    else throw new Error(`Unexpected path command "${command}" in "${d}"`);
    points.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  }
  return points;
}

describe("Relations", () => {
  it("connects two rendered Items with a path of right-angle segments: across, up or down, across", async () => {
    // The Hurricane takes the first Tier and the Spitfire, which overlaps it, the second; the
    // Meteor is clear of the Hurricane, so it shares the first Tier.
    await mountWith(
      [hurricane, spitfire, meteor],
      [{ from: "spitfire", to: "meteor", kind: "influenced" }],
    );

    const [path] = relationPaths();
    // From the right edge of the Spitfire's box, 225.5 + 96 px across, halfway down its Tier at
    // 60 to 120 px; across to halfway to the Meteor; up to halfway down the first Tier; and
    // across to the left edge of the Meteor's box.
    expect(pathPoints(path)).toEqual([
      [321.5, 90],
      [401.3, 90],
      [401.3, 30],
      [481.1, 30],
    ]);
    expect(relationPaths()).toHaveLength(1);
  });
});
