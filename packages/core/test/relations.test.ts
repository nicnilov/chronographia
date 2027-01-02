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
 * hundredth of a pixel. Fails on any other command, such as a curve.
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
    points.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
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

  it("draws nothing for a Relation whose other end is not rendered", async () => {
    await mountWith(
      [spitfire, meteor],
      [
        { from: "spitfire", to: "meteor", kind: "influenced" },
        { from: "spitfire", to: "not-loaded", kind: "competitor" },
      ],
    );

    expect(relationPaths().map((path) => path.dataset.relationTo)).toEqual(["meteor"]);
  });

  it("draws a Relation once its other end arrives in a later window", async () => {
    const fake = await mountWith(
      [spitfire],
      [{ from: "meteor", to: "spitfire", kind: "influenced" }],
    );
    expect(relationPaths()).toHaveLength(0);

    // Dragging right across the whole width brings earlier time into view, which is asked for.
    drag(0, widthPx);
    fake.lastRequest().respond({ items: [meteor], relations: [] });
    await settle();

    expect(relationPaths()).toHaveLength(1);
  });

  it("draws a Relation that several windows bring once", async () => {
    const relation = { from: "spitfire", to: "meteor", kind: "influenced" };
    const fake = await mountWith([spitfire, meteor], [relation]);

    drag(0, widthPx);
    fake.lastRequest().respond({ items: [], relations: [relation] });
    await settle();

    expect(relationPaths()).toHaveLength(1);
  });

  it("draws the same connector whichever way the Relation points", async () => {
    await mountWith(
      [hurricane, spitfire, meteor],
      [{ from: "meteor", to: "spitfire", kind: "influenced" }],
    );

    expect(pathPoints(relationPaths()[0])).toEqual([
      [321.5, 90],
      [401.3, 90],
      [401.3, 30],
      [481.1, 30],
    ]);
  });

  it("joins the left edges of two boxes that overlap across, turning left of both", async () => {
    // The Hurricane's box, 213.5 to 309.5 px across in the first Tier, overlaps the Spitfire's,
    // 225.5 to 321.5 px in the second.
    await mountWith(
      [hurricane, spitfire],
      [{ from: "hurricane", to: "spitfire", kind: "competitor" }],
    );

    const [start, firstTurn, secondTurn, end] = pathPoints(relationPaths()[0]);
    expect(start).toEqual([213.5, 30]);
    expect(end).toEqual([225.5, 90]);
    // Across, down, across: the turn lies left of both boxes.
    expect(firstTurn?.[1]).toBe(30);
    expect(secondTurn?.[1]).toBe(90);
    expect(firstTurn?.[0]).toBe(secondTurn?.[0]);
    expect(firstTurn?.[0]).toBeLessThan(213.5);
  });

  it("moves each connector with its Items as the Timeline pans", async () => {
    await mountWith(
      [hurricane, spitfire, meteor],
      [{ from: "spitfire", to: "meteor", kind: "influenced" }],
    );

    // Left by a tenth of the width, 73.05 px: time moves left by a tenth of the visible range.
    drag(400, 326.95);

    expect(pathPoints(relationPaths()[0])).toEqual([
      [248.45, 90],
      [328.25, 90],
      [328.25, 30],
      [408.05, 30],
    ]);
  });

  it("moves each connector with its Items as the Timeline zooms", async () => {
    await mountWith(
      [hurricane, spitfire, meteor],
      [{ from: "spitfire", to: "meteor", kind: "influenced" }],
    );

    // 1000 px of wheel zooms in by 1.25^10, about 9.3132 times, around the Spitfire at 225.5 px.
    // The Meteor, 255.6 px after it, is then 2380.46 px after it, and every Item is stacked anew
    // in the first Tier, clear of the others.
    wheel(225.5, -1000);

    expect(pathPoints(relationPaths()[0])).toEqual([
      [321.5, 30],
      [1463.73, 30],
      [1463.73, 30],
      [2605.96, 30],
    ]);
  });

  it("draws the connectors in one SVG layer above every Item, which lets clicks through", async () => {
    const fake = await mountWith(
      [spitfire, meteor],
      [
        { from: "spitfire", to: "meteor", kind: "influenced" },
        { from: "hurricane", to: "spitfire", kind: "competitor" },
      ],
    );
    drag(0, widthPx);
    fake.lastRequest().respond({ items: [hurricane], relations: [] });
    await settle();

    const layers = container.querySelectorAll("svg");
    expect(layers).toHaveLength(1);
    const layer = layers[0] as SVGSVGElement;
    expect(relationPaths().every((path) => layer.contains(path))).toBe(true);
    expect(relationPaths()).toHaveLength(2);
    // Later in the document than every Item, the Hurricane drawn since included, it paints over
    // them.
    for (const element of container.querySelectorAll(".chronographia-item")) {
      expect(
        element.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(layer.style.pointerEvents).toBe("none");
  });

  it("marks each connector with its Relation's kind and ends, for the host's CSS", async () => {
    await mountWith([spitfire, meteor], [{ from: "spitfire", to: "meteor", kind: "variant-of" }]);

    const [path] = relationPaths();
    expect(path?.classList.contains("chronographia-relation-variant-of")).toBe(true);
    expect(path?.dataset).toMatchObject({
      relationFrom: "spitfire",
      relationTo: "meteor",
      relationKind: "variant-of",
    });
  });

  it("rounds the connector's corners by the given radius", async () => {
    await mountWith(
      [hurricane, spitfire, meteor],
      [{ from: "spitfire", to: "meteor", kind: "influenced" }],
      { relationCornerRadiusPx: 10 },
    );

    const d = relationPaths()[0]?.getAttribute("d") ?? "";
    // Straight segments stop 10 px short of each corner at 401.3 px across, and a curve turns
    // each corner.
    const numbers = (d.match(/-?[\d.]+/g) ?? []).map(
      (text) => Math.round(Number(text) * 100) / 100,
    );
    expect(d.match(/[A-Z]/g)).toEqual(["M", "L", "Q", "L", "Q", "H"]);
    expect(numbers).toEqual([
      321.5,
      90, // start, at the Spitfire's right edge
      391.3,
      90, // 10 px before the first corner
      401.3,
      90,
      401.3,
      80, // round the first corner
      401.3,
      40, // 10 px before the second corner
      401.3,
      30,
      411.3,
      30, // round the second corner
      481.1, // the Meteor's left edge
    ]);
  });
});

/** Drags across the Thread from one horizontal position to others, then lets go. */
function drag(...clientXs: number[]) {
  const thread = container.querySelector<HTMLElement>(".chronographia-thread");
  const [from, ...to] = clientXs;
  if (!thread || from === undefined) throw new Error("drag needs a Thread and a start");
  thread.dispatchEvent(pointer("pointerdown", from));
  for (const x of to) thread.dispatchEvent(pointer("pointermove", x));
  thread.dispatchEvent(pointer("pointerup", to.at(-1) ?? from));
}

/** Turns the wheel over the Thread; a negative deltaY zooms in. */
function wheel(clientX: number, deltaY: number) {
  const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY });
  // happy-dom's WheelEvent leaves out the MouseEvent fields a browser's has.
  Object.defineProperty(event, "clientX", { value: clientX });
  container.querySelector(".chronographia-thread")?.dispatchEvent(event);
}

/** A primary, main-button pointer event at the given horizontal position. */
function pointer(type: string, clientX: number) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientX,
    clientY: 100,
  });
}
