import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTimeline,
  type DataSource,
  type Item,
  type Milestones,
  type ThreadRequest,
  type ThreadWindow,
  type Timeline,
  type TimelineOptions,
  type TimeRange,
} from "@chronographia/core";

/**
 * A scripted fake Data Source: it records each request and leaves it pending until the
 * test answers it. It has no querying logic of its own.
 */
function scriptedDataSource() {
  const requests: {
    readonly request: ThreadRequest;
    respond(window: ThreadWindow): void;
    fail(error: unknown): void;
  }[] = [];
  const dataSource: DataSource = {
    loadThread(request) {
      return new Promise<ThreadWindow>((resolve, reject) => {
        requests.push({ request, respond: resolve, fail: reject });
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

/** An Item with the given id and Milestones; its other fields are derived from the id. */
function item(fields: { readonly id: string; readonly milestones: Milestones }): Item {
  return {
    title: `Title of ${fields.id}`,
    imageUrl: `https://example.test/${fields.id}.png`,
    description: `Description of ${fields.id}`,
    ...fields,
  };
}

/** First flown 1936-03-05, which is 2255 days after the default range starts. */
const spitfire = item({ id: "spitfire", milestones: { "first-flight": { date: "1936-03-05" } } });

// 1930-01-01 to 1950-01-01 UTC spans 7305 days, so one day is 100 / 7305 percent.
const visibleRange = {
  start: new Date("1930-01-01T00:00:00Z"),
  end: new Date("1950-01-01T00:00:00Z"),
};

let container: HTMLElement;
let timeline: Timeline | undefined;

const day = 24 * 60 * 60 * 1000;

function mount(
  dataSource: DataSource,
  options: {
    placementMilestones?: readonly string[];
    visibleRange?: TimeRange;
    zoomBounds?: TimelineOptions["zoomBounds"];
  } = {},
) {
  container = document.createElement("div");
  document.body.append(container);
  timeline = createTimeline({
    container,
    dataSource,
    placementMilestones: options.placementMilestones ?? ["first-flight"],
    visibleRange: options.visibleRange ?? visibleRange,
    // From a day to 1000 years, wide enough that the bounds only matter where a test sets them.
    zoomBounds: options.zoomBounds ?? { minDurationMs: day, maxDurationMs: 365_250 * day },
  });
  return timeline;
}

function renderedItems(): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(".chronographia-item")];
}

function leftPercent(element: HTMLElement | undefined): number {
  if (!element) throw new Error("Expected an element");
  const match = /^(-?[\d.]+)%$/.exec(element.style.left);
  if (!match?.[1]) throw new Error(`Unexpected left "${element.style.left}"`);
  return Number(match[1]);
}

/** A primary, main-button pointer event at the given horizontal position. */
function pointer(type: string, clientX: number, fields: PointerEventInit = {}) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientX,
    clientY: 100,
    ...fields,
  });
}

afterEach(() => {
  timeline?.destroy();
  timeline = undefined;
  container.remove();
});

describe("Timeline Items", () => {
  it("asks the Data Source once for the Main View within the visible range", () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    expect(fake.requests).toHaveLength(1);
    const { request } = fake.lastRequest();
    expect(request.thread).toEqual({ kind: "main-view" });
    expect(request.window.start.toISOString()).toBe("1930-01-01T00:00:00.000Z");
    expect(request.window.end.toISOString()).toBe("1950-01-01T00:00:00.000Z");
    expect(request.signal.aborted).toBe(false);
  });

  it("renders one element per Item, positioned by its Placement Milestone", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    fake.lastRequest().respond({
      items: [
        spitfire,
        item({ id: "hurricane", milestones: { "first-flight": { date: "1940-01-01" } } }),
      ],
    });
    await settle();

    const elements = renderedItems();
    expect(elements.every((element) => element.style.position === "absolute")).toBe(true);
    expect(elements.map((element) => element.dataset.itemId)).toEqual(["spitfire", "hurricane"]);
    // 1936-03-05 is 2255 days after 1930-01-01; 1940-01-01 is 3652 days after.
    expect(leftPercent(elements[0])).toBeCloseTo((2255 / 7305) * 100, 6);
    expect(leftPercent(elements[1])).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it("draws each Item with its image and title by default", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    fake.lastRequest().respond({
      items: [spitfire],
    });
    await settle();

    const [element] = renderedItems();
    const image = element?.querySelector("img");
    expect(image?.getAttribute("src")).toBe("https://example.test/spitfire.png");
    expect(image?.getAttribute("alt")).toBe("");
    expect(element?.querySelector(".chronographia-item-title")?.textContent).toBe(
      "Title of spitfire",
    );
  });

  it("places an Item by the first configured Placement Milestone, not by other Milestones", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { placementMilestones: ["development-start", "first-flight"] });

    fake.lastRequest().respond({
      items: [
        item({
          id: "spitfire",
          milestones: {
            "first-flight": { date: "1936-03-05" },
            "development-start": { date: "1940-01-01" },
          },
        }),
      ],
    });
    await settle();

    const [element] = renderedItems();
    expect(leftPercent(element)).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it("places an Item without the first Placement Milestone by the next one it has", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { placementMilestones: ["development-start", "first-flight"] });

    fake.lastRequest().respond({
      items: [
        item({
          id: "seafire",
          milestones: {
            "service-entry": { date: "1945-01-01" },
            "first-flight": { date: "1936-03-05" },
          },
        }),
      ],
    });
    await settle();

    const [element] = renderedItems();
    expect(element?.dataset.itemId).toBe("seafire");
    expect(leftPercent(element)).toBeCloseTo((2255 / 7305) * 100, 6);
  });

  it("leaves out an Item with none of the Placement Milestones and still draws the others", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { placementMilestones: ["development-start", "first-flight"] });

    fake.lastRequest().respond({
      items: [
        spitfire,
        item({ id: "mig-21bis", milestones: { "service-entry": { date: "1940-01-01" } } }),
        item({ id: "miles-m52", milestones: { "development-start": { date: "1940-01-01" } } }),
      ],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual([
      "spitfire",
      "miles-m52",
    ]);
  });

  it("places an Item dated in the years 0 to 99 in that year, not in 1900 to 1999", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, {
      visibleRange: {
        start: new Date("0050-01-01T00:00:00Z"),
        end: new Date("0052-01-01T00:00:00Z"),
      },
    });

    fake.lastRequest().respond({
      items: [item({ id: "aeolipile", milestones: { "first-flight": { date: "0050-07-01" } } })],
    });
    await settle();

    // 0050-07-01 is 181 days into the 730-day range (50 and 51 are common years).
    expect(leftPercent(renderedItems()[0])).toBeCloseTo((181 / 730) * 100, 6);
  });

  it("does not render an Item whose Placement Milestone date cannot be read", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    fake.lastRequest().respond({
      items: [
        spitfire,
        item({ id: "mystery", milestones: { "first-flight": { date: "1938-13-45" } } }),
      ],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual(["spitfire"]);
  });

  it("does not render an Item whose Placement Milestone is a date-time rather than a calendar date", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    fake.lastRequest().respond({
      items: [
        spitfire,
        item({ id: "timed", milestones: { "first-flight": { date: "1938-06-01T12:00:00Z" } } }),
      ],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual(["spitfire"]);
  });

  it("does not fall back to the next Placement Milestone when the first one it has cannot be read", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { placementMilestones: ["development-start", "first-flight"] });

    fake.lastRequest().respond({
      items: [
        spitfire,
        item({
          id: "mystery",
          milestones: {
            "development-start": { date: "1938-13-45" },
            "first-flight": { date: "1940-01-01" },
          },
        }),
      ],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual(["spitfire"]);
  });
});

describe("Timeline axis", () => {
  function ticks(): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick")];
  }

  it("labels every year in the visible range at the start of that year", () => {
    mount(scriptedDataSource().dataSource);

    const labels = ticks().map((tick) => tick.textContent);
    expect(labels.join(" ")).toBe(
      "1930 1931 1932 1933 1934 1935 1936 1937 1938 1939 1940 " +
        "1941 1942 1943 1944 1945 1946 1947 1948 1949 1950",
    );
    const positions = ticks().map(leftPercent);
    expect(positions[0]).toBeCloseTo(0, 6);
    // 1931-01-01 is 365 days in; 1933-01-01 is 1096 (1932 is a leap year).
    expect(positions[1]).toBeCloseTo((365 / 7305) * 100, 6);
    expect(positions[3]).toBeCloseTo((1096 / 7305) * 100, 6);
    expect(positions[20]).toBeCloseTo(100, 6);
  });

  it("starts at the first whole year when the range begins mid-year", () => {
    mount(scriptedDataSource().dataSource, {
      // 184 days, then 365 days to 1932-01-01.
      visibleRange: {
        start: new Date("1930-07-01T00:00:00Z"),
        end: new Date("1932-01-01T00:00:00Z"),
      },
    });

    expect(ticks().map((tick) => tick.textContent)).toEqual(["1931", "1932"]);
    expect(leftPercent(ticks()[0])).toBeCloseTo((184 / 549) * 100, 6);
  });

  it("labels years 0 to 99 as themselves, not as 1900 to 1999", () => {
    mount(scriptedDataSource().dataSource, {
      visibleRange: {
        start: new Date("0050-01-01T00:00:00Z"),
        end: new Date("0052-01-01T00:00:00Z"),
      },
    });

    expect(ticks().map((tick) => tick.textContent)).toEqual(["50", "51", "52"]);
    // 50 and 51 are common years: 365 days each.
    expect(leftPercent(ticks()[1])).toBeCloseTo(50, 6);
  });
});

describe("Creating a Timeline", () => {
  it("rejects a visible range that does not start before it ends", () => {
    const at = new Date("1940-01-01T00:00:00Z");
    expect(() =>
      mount(scriptedDataSource().dataSource, { visibleRange: { start: at, end: at } }),
    ).toThrow(/visibleRange.*start.*before.*end/);
  });

  it("rejects a visible range with an invalid date", () => {
    const visibleRange = { start: new Date("not a date"), end: new Date("1950-01-01T00:00:00Z") };
    expect(() => mount(scriptedDataSource().dataSource, { visibleRange })).toThrow(
      /visibleRange.*valid dates/,
    );
  });

  it("rejects zoom bounds whose minimum is not positive or exceeds the maximum", () => {
    for (const zoomBounds of [
      { minDurationMs: 0, maxDurationMs: 365_250 * day },
      { minDurationMs: 20_000 * day, maxDurationMs: 10_000 * day },
      { minDurationMs: day, maxDurationMs: Number.POSITIVE_INFINITY },
      { minDurationMs: Number.NaN, maxDurationMs: 365_250 * day },
    ]) {
      expect(() => mount(scriptedDataSource().dataSource, { zoomBounds })).toThrow(/zoomBounds/);
    }
  });

  it("rejects a visible range shorter or longer than the zoom bounds allow", () => {
    // The default visible range lasts 7305 days.
    for (const zoomBounds of [
      { minDurationMs: 7306 * day, maxDurationMs: 10_000 * day },
      { minDurationMs: day, maxDurationMs: 7304 * day },
    ]) {
      expect(() => mount(scriptedDataSource().dataSource, { zoomBounds })).toThrow(
        /visibleRange.*zoomBounds/,
      );
    }
  });

  it("accepts a visible range exactly as long as a zoom bound", () => {
    const zoomBounds = { minDurationMs: 7305 * day, maxDurationMs: 7305 * day };
    expect(() => mount(scriptedDataSource().dataSource, { zoomBounds })).not.toThrow();
  });
});

describe("Destroying a Timeline", () => {
  it("removes everything it added to the container", async () => {
    const fake = scriptedDataSource();
    const mounted = mount(fake.dataSource);
    fake.lastRequest().respond({
      items: [spitfire],
    });
    await settle();

    mounted.destroy();

    expect(container.childNodes).toHaveLength(0);
  });

  it("aborts its pending request and ignores a response that arrives later", async () => {
    const fake = scriptedDataSource();
    const mounted = mount(fake.dataSource);
    const pending = fake.lastRequest();

    mounted.destroy();
    expect(pending.request.signal.aborted).toBe(true);

    pending.respond({
      items: [spitfire],
    });
    await settle();

    expect(container.childNodes).toHaveLength(0);
  });

  it("ignores a request that fails after it was aborted", async () => {
    const fake = scriptedDataSource();
    const mounted = mount(fake.dataSource);

    mounted.destroy();
    // A fetch-based Data Source rejects like this once its signal is aborted. Vitest fails the
    // test if the rejection goes unhandled.
    fake.lastRequest().fail(new DOMException("The operation was aborted.", "AbortError"));
    await settle();

    expect(container.childNodes).toHaveLength(0);
  });
});

describe("Panning by dragging", () => {
  // happy-dom does no layout, so the test lays the Timeline out at a fixed width, as a browser
  // would. At 730.5 px across the default 7305-day range, one pixel is 10 days.
  const widthPx = 730.5;

  function layOut() {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx, 400),
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function threadElement(): HTMLElement {
    const element = container.querySelector<HTMLElement>(".chronographia-thread");
    if (!element) throw new Error("No Thread rendered");
    return element;
  }

  /** Drags across the Thread from one horizontal position to others, then lets go. */
  function drag(...clientXs: number[]) {
    const [from, ...to] = clientXs;
    if (from === undefined) throw new Error("drag needs a starting position");
    const target = threadElement();
    target.dispatchEvent(pointer("pointerdown", from));
    for (const x of to) target.dispatchEvent(pointer("pointermove", x));
    target.dispatchEvent(pointer("pointerup", to.at(-1) ?? from));
  }

  // Dragging left by 36.5 px pans by 365 days, to 1931-01-01 to 1951-01-01. The Spitfire's
  // 1936-03-05 is then 2255 - 365 = 1890 days after the start.
  const spitfireAfterPanningLeft = (1890 / 7305) * 100;

  async function mountWithSpitfire() {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({
      items: [spitfire],
    });
    await settle();
    return fake;
  }

  it("moves Items left when the viewer drags left, revealing later time", async () => {
    await mountWithSpitfire();

    drag(400, 363.5);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireAfterPanningLeft, 6);
  });

  function tickLabels(): (string | null)[] {
    return [...container.querySelectorAll(".chronographia-axis-tick")].map(
      (tick) => tick.textContent,
    );
  }

  it("moves the axis ticks with the Items, adding years as they come into view", async () => {
    await mountWithSpitfire();

    drag(400, 363.5);

    const ticks = [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick")];
    expect(tickLabels().join(" ")).toBe(
      "1931 1932 1933 1934 1935 1936 1937 1938 1939 1940 " +
        "1941 1942 1943 1944 1945 1946 1947 1948 1949 1950 1951",
    );
    expect(leftPercent(ticks[0])).toBeCloseTo(0, 6);
    // 1933-01-01 is 731 days after 1931-01-01 (1932 is a leap year).
    expect(leftPercent(ticks[2])).toBeCloseTo((731 / 7305) * 100, 6);
    expect(leftPercent(ticks.at(-1))).toBeCloseTo(100, 6);
  });

  it("moves Items right when the viewer drags right, following the pointer through the drag", async () => {
    await mountWithSpitfire();

    // The moves add up to 73 px right of where the drag started, which is 730 days.
    drag(100, 110, 150, 173);

    const [element] = renderedItems();
    expect(leftPercent(element)).toBeCloseTo(((2255 + 730) / 7305) * 100, 6);
    expect(tickLabels().slice(0, 2)).toEqual(["1929", "1930"]);
  });

  it("pans using the Items already loaded, without asking the Data Source again", async () => {
    const fake = await mountWithSpitfire();

    drag(400, 300, 200);
    await settle();

    expect(fake.requests).toHaveLength(1);
    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual(["spitfire"]);
  });

  it("stops panning when the viewer lets go", async () => {
    await mountWithSpitfire();

    drag(400, 363.5);
    threadElement().dispatchEvent(pointer("pointermove", 0));

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireAfterPanningLeft, 6);
  });

  it("stops panning when the browser cancels the pointer", async () => {
    await mountWithSpitfire();

    threadElement().dispatchEvent(pointer("pointerdown", 400));
    threadElement().dispatchEvent(pointer("pointermove", 363.5));
    threadElement().dispatchEvent(pointer("pointercancel", 363.5));
    threadElement().dispatchEvent(pointer("pointermove", 0));

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireAfterPanningLeft, 6);
  });

  it("does not pan when dragging with a button other than the main one", async () => {
    await mountWithSpitfire();

    threadElement().dispatchEvent(pointer("pointerdown", 400, { button: 2 }));
    threadElement().dispatchEvent(pointer("pointermove", 300, { button: 2 }));

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 7305) * 100, 6);
  });

  it("keeps the scale the Timeline had when the drag began", async () => {
    await mountWithSpitfire();

    const target = threadElement();
    target.dispatchEvent(pointer("pointerdown", 400));
    // The Timeline is laid out at twice the width mid-drag; the drag keeps its starting scale.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx * 2, 400),
    );
    target.dispatchEvent(pointer("pointermove", 363.5));
    target.dispatchEvent(pointer("pointerup", 363.5));

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireAfterPanningLeft, 6);
  });

  it("places Items that arrive after a pan within the panned range", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    drag(400, 363.5);
    fake.lastRequest().respond({
      items: [spitfire],
    });
    await settle();

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireAfterPanningLeft, 6);
  });
});

describe("Zooming with the wheel", () => {
  // As for panning, the Timeline is laid out at 730.5 px, so one pixel is 10 days at first.
  // The Spitfire (1936-03-05, day 2255) is then at 225.5 px.
  const widthPx = 730.5;
  const spitfireLeft = (2255 / 7305) * 100;
  /** First flown 1940-01-01, 3652 days after the range starts and 1397 after the Spitfire. */
  const hurricane = item({
    id: "hurricane",
    milestones: { "first-flight": { date: "1940-01-01" } },
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function mountWithItems(options: Parameters<typeof mount>[1] = {}) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx, 400),
    );
    const fake = scriptedDataSource();
    mount(fake.dataSource, options);
    fake.lastRequest().respond({ items: [spitfire, hurricane] });
    await settle();
    return fake;
  }

  /** Turns the wheel over the Thread; a negative deltaY (wheel away from the viewer) zooms in. */
  function wheel(clientX: number, deltaY: number, fields: WheelEventInit = {}): WheelEvent {
    const event = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY: 100,
      deltaY,
      ...fields,
    });
    // happy-dom's WheelEvent leaves out the MouseEvent fields a browser's has, so the
    // pointer position is set by hand.
    Object.defineProperty(event, "clientX", { value: clientX });
    const thread = container.querySelector(".chronographia-thread");
    if (!thread) throw new Error("No Thread rendered");
    thread.dispatchEvent(event);
    return event;
  }

  function leftOf(id: string): number {
    return leftPercent(renderedItems().find((element) => element.dataset.itemId === id));
  }

  it("zooms in around the pointer, keeping the time under it in place", async () => {
    await mountWithItems();

    wheel(225.5, -100);

    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
    expect(leftOf("hurricane")).toBeGreaterThan((3652 / 7305) * 100);
  });

  it("zooms out around the pointer, and back to where it began", async () => {
    await mountWithItems();
    // The Hurricane is at 365.2 px.
    wheel(365.2, 100);

    expect(leftOf("hurricane")).toBeCloseTo((3652 / 7305) * 100, 6);
    expect(leftOf("spitfire")).toBeGreaterThan(spitfireLeft);

    wheel(365.2, -100);

    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
    expect(leftOf("hurricane")).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it("zooms the axis with the Items, labelling only the years still in view", async () => {
    await mountWithItems();

    // Zooming in on the Hurricane at 1940-01-01, mid-range, leaves its first and last years out.
    wheel(365.2, -500);

    const ticks = [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick")];
    const labels = ticks.map((tick) => Number(tick.textContent));
    expect(labels).toContain(1940);
    expect(labels[0]).toBeGreaterThan(1930);
    expect(labels.at(-1)).toBeLessThan(1950);
    const tick1940 = ticks[labels.indexOf(1940)];
    expect(leftPercent(tick1940)).toBeCloseTo((3652 / 7305) * 100, 6);
    expect(leftOf("hurricane")).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it("reads wheel movement given in lines as well as in pixels", async () => {
    await mountWithItems();

    wheel(225.5, -3, { deltaMode: WheelEvent.DOM_DELTA_LINE });

    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
    expect(leftOf("hurricane")).toBeGreaterThan((3652 / 7305) * 100);
  });

  it("stops zooming in at the minimum duration, still around the pointer", async () => {
    await mountWithItems({
      zoomBounds: { minDurationMs: 2000 * day, maxDurationMs: 36_525 * day },
    });

    wheel(225.5, -10_000);

    // At 2000 days across, the Hurricane is 1397 days, so 69.85%, right of the Spitfire.
    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
    expect(leftOf("hurricane")).toBeCloseTo(spitfireLeft + 69.85, 6);

    wheel(225.5, -100);

    expect(leftOf("hurricane")).toBeCloseTo(spitfireLeft + 69.85, 6);
  });

  it("stops zooming out at the maximum duration, still around the pointer", async () => {
    await mountWithItems({ zoomBounds: { minDurationMs: day, maxDurationMs: 13_970 * day } });

    wheel(225.5, 10_000);

    // At 13970 days across, the Hurricane is 1397 days, so 10%, right of the Spitfire.
    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
    expect(leftOf("hurricane")).toBeCloseTo(spitfireLeft + 10, 6);

    wheel(225.5, 100);

    expect(leftOf("hurricane")).toBeCloseTo(spitfireLeft + 10, 6);
  });

  it("keeps the page from scrolling while the wheel zooms", async () => {
    await mountWithItems();

    expect(wheel(225.5, -100).defaultPrevented).toBe(true);
  });

  it("keeps the page from scrolling when the wheel turns at a zoom bound", async () => {
    await mountWithItems({ zoomBounds: { minDurationMs: day, maxDurationMs: 7305 * day } });

    expect(wheel(225.5, 100).defaultPrevented).toBe(true);
    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
  });

  it("leaves a sideways scroll to the page", async () => {
    await mountWithItems();

    expect(wheel(225.5, 0, { deltaX: 50 }).defaultPrevented).toBe(false);
    expect(leftOf("spitfire")).toBeCloseTo(spitfireLeft, 6);
  });

  it("keeps the time under the pointer in place when the wheel zooms mid-drag", async () => {
    await mountWithItems();
    const thread = container.querySelector(".chronographia-thread");
    if (!thread) throw new Error("No Thread rendered");

    thread.dispatchEvent(pointer("pointerdown", 225.5));
    // Zooms in to 0.8 of 7305 days, 5844 days, around the Spitfire under the pointer.
    wheel(225.5, -100);
    thread.dispatchEvent(pointer("pointermove", 262));
    thread.dispatchEvent(pointer("pointerup", 262));

    // The Spitfire follows the pointer to 262 px, and the Hurricane stays 1397 of the
    // zoomed 5844 days to its right.
    const spitfireAfterDrag = (262 / widthPx) * 100;
    expect(leftOf("spitfire")).toBeCloseTo(spitfireAfterDrag, 6);
    expect(leftOf("hurricane")).toBeCloseTo(spitfireAfterDrag + (1397 / 5844) * 100, 6);
  });

  it("zooms the Items already loaded, as nothing loads Gaps yet", async () => {
    const fake = await mountWithItems();

    wheel(225.5, -100);
    wheel(225.5, 300);
    await settle();

    expect(fake.requests).toHaveLength(1);
  });
});

describe("Cards", () => {
  /** A Hurricane first flown 1935-11-06, beside the Spitfire. */
  const hurricane = item({
    id: "hurricane",
    milestones: { "first-flight": { date: "1935-11-06" } },
  });

  async function mountWithItems(...items: Item[]) {
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items });
    await settle();
    return fake;
  }

  function renderedItem(id: string): HTMLElement {
    const element = container.querySelector<HTMLElement>(
      `.chronographia-item[data-item-id="${id}"]`,
    );
    if (!element) throw new Error(`Item ${id} is not rendered`);
    return element;
  }

  /** Clicks an element as a viewer would: press, release, then the click the browser fires. */
  function click(target: Element, clientX = 100) {
    target.dispatchEvent(pointer("pointerdown", clientX));
    target.dispatchEvent(pointer("pointerup", clientX));
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX }));
  }

  function cards(): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>(".chronographia-card")];
  }

  function openCard(): HTMLElement {
    const [card, ...others] = cards();
    if (!card) throw new Error("No Card is open");
    expect(others).toHaveLength(0);
    return card;
  }

  it("opens a Card showing the clicked Item's title, image and short description", async () => {
    await mountWithItems(spitfire, hurricane);

    click(renderedItem("spitfire"));

    const card = openCard();
    expect(card.querySelector(".chronographia-card-title")?.textContent).toBe("Title of spitfire");
    expect(card.querySelector(".chronographia-card-description")?.textContent).toBe(
      "Description of spitfire",
    );
    expect(card.querySelector<HTMLImageElement>(".chronographia-card-image")?.src).toBe(
      "https://example.test/spitfire.png",
    );
  });

  it("replaces an open Card when another Item is clicked", async () => {
    await mountWithItems(spitfire, hurricane);
    click(renderedItem("spitfire"));

    click(renderedItem("hurricane"));

    expect(openCard().querySelector(".chronographia-card-title")?.textContent).toBe(
      "Title of hurricane",
    );
  });

  it("closes the Card through its close control", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    const close = openCard().querySelector<HTMLButtonElement>("button.chronographia-card-close");
    if (!close) throw new Error("The Card has no close control");
    expect(close.getAttribute("aria-label")).toBe("Close");
    click(close);

    expect(cards()).toHaveLength(0);
  });

  it("closes the Card when the viewer presses Escape", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(cards()).toHaveLength(0);
  });

  it("keeps the Card open when the viewer presses another key", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    expect(cards()).toHaveLength(1);
  });

  it("closes the Card on a click outside the Timeline", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    click(document.body);

    expect(cards()).toHaveLength(0);
  });

  it("closes the Card on a click on the Timeline away from any Item", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    click(container.querySelector(".chronographia-thread") ?? container);

    expect(cards()).toHaveLength(0);
  });

  it("keeps the Card open on a click inside it", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    click(openCard().querySelector(".chronographia-card-description") ?? container);

    expect(cards()).toHaveLength(1);
  });

  it("does not open a Card when a drag starts on an Item", async () => {
    await mountWithItems(spitfire);
    const target = renderedItem("spitfire");

    target.dispatchEvent(pointer("pointerdown", 100));
    target.dispatchEvent(pointer("pointermove", 140));
    target.dispatchEvent(pointer("pointerup", 140));
    // A browser still fires a click after a drag, at the element that captured the pointer.
    container
      .querySelector(".chronographia-timeline")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 140 }));

    expect(cards()).toHaveLength(0);
  });

  it("keeps the Card open when the viewer drags the Timeline", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));
    const thread = container.querySelector(".chronographia-thread") ?? container;

    thread.dispatchEvent(pointer("pointerdown", 100));
    thread.dispatchEvent(pointer("pointermove", 140));
    thread.dispatchEvent(pointer("pointerup", 140));
    thread.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

    expect(cards()).toHaveLength(1);
  });

  it("opens the Card for an Item clicked while the pointer is captured by the Timeline", async () => {
    await mountWithItems(spitfire);
    const timelineRoot = container.querySelector(".chronographia-timeline");
    if (!timelineRoot) throw new Error("No Timeline rendered");

    // A browser fires the click at the element holding pointer capture, not at the Item.
    renderedItem("spitfire").dispatchEvent(pointer("pointerdown", 100));
    timelineRoot.dispatchEvent(pointer("pointerup", 101));
    timelineRoot.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

    expect(openCard().dataset.itemId).toBe("spitfire");
  });

  it("places the Card at its Item's place in time and keeps it there as the Timeline pans", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 730.5, 400),
    );
    try {
      await mountWithItems(spitfire);
      click(renderedItem("spitfire"));
      expect(leftPercent(openCard())).toBeCloseTo((2255 / 7305) * 100, 6);

      // Dragging left by 36.5 px pans by 365 days.
      const thread = container.querySelector(".chronographia-thread") ?? container;
      thread.dispatchEvent(pointer("pointerdown", 400));
      thread.dispatchEvent(pointer("pointermove", 363.5));
      thread.dispatchEvent(pointer("pointerup", 363.5));

      expect(leftPercent(openCard())).toBeCloseTo((1890 / 7305) * 100, 6);
      expect(leftPercent(openCard())).toBeCloseTo(leftPercent(renderedItem("spitfire")), 6);
    } finally {
      vi.restoreAllMocks();
    }
  });

  /** First flown 1945-01-01, 5479 days into the default range: three quarters across it. */
  const meteor = item({ id: "meteor", milestones: { "first-flight": { date: "1945-01-01" } } });

  /** A `right` given in percent, as a number. */
  function rightPercent(element: HTMLElement): number {
    const match = /^(-?[\d.]+)%$/.exec(element.style.right);
    if (!match?.[1]) throw new Error(`Unexpected right "${element.style.right}"`);
    return Number(match[1]);
  }

  it("opens the Card towards the middle of the Timeline, so it stays in view", async () => {
    await mountWithItems(spitfire, meteor);

    click(renderedItem("spitfire"));
    // Spitfire sits in the left half, so its Card starts at it and extends to the right.
    expect(leftPercent(openCard())).toBeCloseTo((2255 / 7305) * 100, 6);
    expect(openCard().style.right).toBe("");

    click(renderedItem("meteor"));
    // The Meteor sits in the right half, so its Card ends at it and extends to the left.
    expect(rightPercent(openCard())).toBeCloseTo(100 - (5479 / 7305) * 100, 6);
    expect(openCard().style.left).toBe("");
  });

  it("keeps a Card that extends left at its Item's place in time as the Timeline pans", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 730.5, 400),
    );
    try {
      await mountWithItems(meteor);
      click(renderedItem("meteor"));

      // Dragging left by 36.5 px pans by 365 days.
      const thread = container.querySelector(".chronographia-thread") ?? container;
      thread.dispatchEvent(pointer("pointerdown", 400));
      thread.dispatchEvent(pointer("pointermove", 363.5));
      thread.dispatchEvent(pointer("pointerup", 363.5));

      expect(rightPercent(openCard())).toBeCloseTo(100 - (5114 / 7305) * 100, 6);
      expect(openCard().style.left).toBe("");
    } finally {
      vi.restoreAllMocks();
    }
  });

  /**
   * Lays the Timeline out 400 px tall, with each Item 60 px tall at the height `topPx` gives
   * it, as a host's CSS would stack them.
   */
  function layOutItemsAt(topPx: Record<string, number>) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const top = this.dataset.itemId ? topPx[this.dataset.itemId] : undefined;
      if (this.classList.contains("chronographia-item") && top !== undefined)
        return new DOMRect(100, 50 + top, 96, 60);
      return new DOMRect(0, 50, 730.5, 400);
    });
  }

  it("opens the Card below an Item in the top half of the Timeline", async () => {
    layOutItemsAt({ spitfire: 20 });
    try {
      await mountWithItems(spitfire);
      click(renderedItem("spitfire"));

      expect(openCard().style.top).toBe("80px");
      expect(openCard().style.bottom).toBe("");
      // No taller than the room below the Item, so the Timeline does not clip it.
      expect(openCard().style.maxHeight).toBe("320px");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("opens the Card above an Item in the bottom half of the Timeline", async () => {
    layOutItemsAt({ spitfire: 300 });
    try {
      await mountWithItems(spitfire);
      click(renderedItem("spitfire"));

      expect(openCard().style.bottom).toBe("100px");
      expect(openCard().style.top).toBe("");
      // No taller than the room above the Item, so the Timeline does not clip it.
      expect(openCard().style.maxHeight).toBe("300px");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("leaves the Card's appearance to the host's CSS, wherever it opens", async () => {
    const style = document.createElement("style");
    style.textContent = `
      .chronographia-card { background-color: rgb(1, 2, 3); }
      .chronographia-card-title { color: rgb(4, 5, 6); }
    `;
    document.head.append(style);
    try {
      await mountWithItems(spitfire, meteor);
      // Spitfire in the left half and the Meteor in the right, each in the top and then the
      // bottom half: the Card opens in all four directions.
      for (const topPx of [20, 300]) {
        layOutItemsAt({ spitfire: topPx, meteor: topPx });
        for (const id of ["spitfire", "meteor"]) {
          click(renderedItem(id));
          const card = openCard();

          expect(getComputedStyle(card).backgroundColor).toBe("rgb(1, 2, 3)");
          const title = card.querySelector(".chronographia-card-title");
          if (!title) throw new Error("The Card has no title");
          expect(getComputedStyle(title).color).toBe("rgb(4, 5, 6)");
          // The library sets only where the Card is and how tall it may be, never how it looks.
          const inlineProperties = Array.from({ length: card.style.length }, (_, i) =>
            card.style.item(i),
          );
          expect(["bottom", "left", "max-height", "position", "right", "top"]).toEqual(
            expect.arrayContaining(inlineProperties),
          );
        }
      }
    } finally {
      vi.restoreAllMocks();
      style.remove();
    }
  });

  // The Timeline draws Items only once so far, before any Card can be open. These need a
  // window reload while a Card is open, which arrives with "Windows load as you pan" (#20).
  it.todo("moves an open Card to its Item among Items redrawn by a window reload");
  it.todo("closes an open Card when a window reload no longer draws its Item");

  it("removes an open Card when the Timeline is destroyed", async () => {
    await mountWithItems(spitfire);
    click(renderedItem("spitfire"));

    timeline?.destroy();
    timeline = undefined;

    expect(container.childNodes).toHaveLength(0);
  });
});
