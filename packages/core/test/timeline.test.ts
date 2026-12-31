import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTimeline,
  type DataSource,
  type Item,
  type Milestones,
  type ThreadRequest,
  type ThreadWindow,
  type Timeline,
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

function mount(
  dataSource: DataSource,
  options: { placementMilestones?: readonly string[]; visibleRange?: TimeRange } = {},
) {
  container = document.createElement("div");
  document.body.append(container);
  timeline = createTimeline({
    container,
    dataSource,
    placementMilestones: options.placementMilestones ?? ["first-flight"],
    visibleRange: options.visibleRange ?? visibleRange,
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

    // Each move is measured from where the drag started: the last one, 73 px right, is 730 days.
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
