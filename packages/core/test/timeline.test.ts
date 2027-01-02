import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

/**
 * An Item with the given id and Milestones; its other fields are derived from the id. It is a
 * Lineage Root unless `root` says otherwise.
 */
function item(fields: {
  readonly id: string;
  readonly milestones: Milestones;
  readonly root?: boolean;
}): Item {
  return {
    title: `Title of ${fields.id}`,
    imageUrl: `https://example.test/${fields.id}.png`,
    description: `Description of ${fields.id}`,
    root: true,
    ...fields,
  };
}

/** First flown 1936-03-05, which is 2255 days after the default range starts. */
const spitfire = item({ id: "spitfire", milestones: { "first-flight": { date: "1936-03-05" } } });
/** Where the Spitfire sits across the default range, as a percentage of its width. */
const spitfireLeft = (2255 / 7305) * 100;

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
    milestoneKinds?: readonly string[];
    visibleRange?: TimeRange;
    zoomBounds?: TimelineOptions["zoomBounds"];
    timeBounds?: TimeRange;
    renderCard?: TimelineOptions["renderCard"];
    spans?: TimelineOptions["spans"];
  } = {},
) {
  container = document.createElement("div");
  // The host page's CSS sets the font, and the axis sizes its labels by it.
  container.style.fontSize = "10px";
  document.body.append(container);
  timeline = createTimeline({
    container,
    dataSource,
    milestoneKinds: options.milestoneKinds ?? ["first-flight"],
    visibleRange: options.visibleRange ?? visibleRange,
    // From a day to 1000 years, wide enough that the bounds only matter where a test sets them.
    zoomBounds: options.zoomBounds ?? { minDurationMs: day, maxDurationMs: 365_250 * day },
    ...(options.timeBounds && { timeBounds: options.timeBounds }),
    ...(options.renderCard && { renderCard: options.renderCard }),
    ...(options.spans && { spans: options.spans }),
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

/**
 * A wheel event at the given horizontal position. happy-dom's WheelEvent leaves out the
 * MouseEvent fields a browser's has, so the pointer position is set by hand.
 */
function wheelEvent(clientX: number, fields: WheelEventInit = {}): WheelEvent {
  const event = new WheelEvent("wheel", {
    bubbles: true,
    cancelable: true,
    clientY: 100,
    ...fields,
  });
  Object.defineProperty(event, "clientX", { value: clientX });
  return event;
}

afterEach(() => {
  timeline?.destroy();
  timeline = undefined;
  container.remove();
});

describe("Timeline Items", () => {
  it("asks the Data Source once for the Main View in a window covering the visible range", () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    expect(fake.requests).toHaveLength(1);
    const { request } = fake.lastRequest();
    expect(request.thread).toEqual({ kind: "main-view" });
    expect(request.window.start.getTime()).toBeLessThanOrEqual(visibleRange.start.getTime());
    expect(request.window.end.getTime()).toBeGreaterThanOrEqual(visibleRange.end.getTime());
    expect(request.signal.aborted).toBe(false);
  });

  it("asks the Data Source for the Main View and renders the Items it returns", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    expect(fake.lastRequest().request.thread).toEqual({ kind: "main-view" });
    fake.lastRequest().respond({
      items: [
        spitfire,
        item({
          id: "seafire",
          root: false,
          milestones: { "first-flight": { date: "1942-01-01" } },
        }),
      ],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual([
      "spitfire",
      "seafire",
    ]);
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

  it("places an Item by the first declared kind it has, not by its other Milestones", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { milestoneKinds: ["development-start", "first-flight"] });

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

  it("places an Item without the first declared kind by the next declared kind it has", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { milestoneKinds: ["development-start", "first-flight"] });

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

  it("places an Item with none of the higher-priority kinds by the first declared kind it has", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, {
      milestoneKinds: ["development-start", "first-flight", "service-entry", "retired"],
    });

    fake.lastRequest().respond({
      items: [
        item({
          id: "mig-21bis",
          milestones: { retired: { date: "1949-01-01" }, "service-entry": { date: "1940-01-01" } },
        }),
      ],
    });
    await settle();

    const [element] = renderedItems();
    expect(element?.dataset.itemId).toBe("mig-21bis");
    expect(leftPercent(element)).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it.each([
    ["no Milestone", {}],
    ["only an undeclared kind", { "service-entry": { date: "1940-01-01" } }],
  ])("does not throw on an Item with %s, and still draws the others", async (_, milestones) => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { milestoneKinds: ["development-start", "first-flight"] });

    // Such an Item breaks the rule that every Item has a declared Milestone, so it can only
    // reach the Timeline by getting past the types.
    fake.lastRequest().respond({
      items: [spitfire, item({ id: "broken", milestones: milestones as Milestones })],
    });
    await settle();

    expect(renderedItems().map((element) => element.dataset.itemId)).toEqual(["spitfire"]);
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

  it("does not fall back to the next declared kind when the Placement Milestone's date cannot be read", async () => {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { milestoneKinds: ["development-start", "first-flight"] });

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
  // happy-dom does no layout, so the test lays the Timeline out at a fixed width, as a browser
  // would.
  const widthPx = 730.5;

  function layOut(width = widthPx) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, width, 400),
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /**
   * Stands in for the browser's ResizeObserver, which happy-dom never fires. Returns a function
   * that reports a resize to every observer.
   */
  function observeResizes(): () => void {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    return () => {
      for (const callback of callbacks) callback();
    };
  }

  function ticks(kind: "minor" | "major" = "minor"): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>(`.chronographia-axis-tick-${kind}`)];
  }

  function labels(kind: "minor" | "major" = "minor"): (string | null)[] {
    return ticks(kind).map((tick) => tick.textContent);
  }

  function years(from: string, to: string): TimeRange {
    return { start: new Date(`${from}T00:00:00Z`), end: new Date(`${to}T00:00:00Z`) };
  }

  it("labels centuries when zoomed out to a millennium", () => {
    layOut(400);
    mount(scriptedDataSource().dataSource, { visibleRange: years("1000-01-01", "2000-01-01") });

    expect(labels().join(" ")).toBe("1000 1100 1200 1300 1400 1500 1600 1700 1800 1900 2000");
    expect(ticks("major")).toEqual([]);
  });

  it("labels decades across two centuries", () => {
    layOut();
    mount(scriptedDataSource().dataSource, { visibleRange: years("1800-01-01", "2000-01-01") });

    expect(labels()).toEqual(Array.from({ length: 21 }, (_, index) => String(1800 + 10 * index)));
  });

  it("labels every year across two decades, at the start of that year", () => {
    layOut();
    mount(scriptedDataSource().dataSource);

    expect(labels().join(" ")).toBe(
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
    layOut();
    // 184 days to 1931-01-01, and 7305 days in all.
    mount(scriptedDataSource().dataSource, { visibleRange: years("1930-07-01", "1950-07-01") });

    expect(labels()[0]).toBe("1931");
    expect(labels().at(-1)).toBe("1950");
    expect(leftPercent(ticks()[0])).toBeCloseTo((184 / 7305) * 100, 6);
  });

  it("labels months across two years, with each year as a major tick", () => {
    layOut(800);
    mount(scriptedDataSource().dataSource, { visibleRange: years("1955-01-01", "1957-01-01") });

    const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec";
    expect(labels().join(" ")).toBe(`${months} ${months} Jan`);
    expect(labels("major")).toEqual(["1955", "1956", "1957"]);
    // 1956-01-01 is 365 of the 731 days in.
    expect(leftPercent(ticks("major")[1])).toBeCloseTo((365 / 731) * 100, 6);
  });

  it("labels days across a few weeks, with each month as a major tick", () => {
    layOut();
    mount(scriptedDataSource().dataSource, { visibleRange: years("1955-02-10", "1955-03-02") });

    expect(labels().join(" ")).toBe("10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 1 2");
    expect(labels("major")).toEqual(["Feb 1955", "Mar 1955"]);
    // 1955-03-01 is 19 of the 20 days in.
    expect(leftPercent(ticks("major")[1])).toBeCloseTo(95, 6);
  });

  // At 10 px type, a 2-character day label needs 22 px between ticks (6 px a character and a
  // 10 px gap), so the width per day decides which day step fits.
  describe("day steps", () => {
    it("marks the 26th in every month at the 5-day step, February included", () => {
      layOut();
      // 90 days, about 8.1 px a day: labels fit 3 days apart but not 2.
      mount(scriptedDataSource().dataSource, { visibleRange: years("1955-01-01", "1955-04-01") });

      const month = "1 6 11 16 21 26";
      expect(labels().join(" ")).toBe(`${month} ${month} ${month} 1`);
    });

    it("marks the 26th of February in a leap year at the 5-day step", () => {
      layOut();
      // 91 days, about 8.0 px a day.
      mount(scriptedDataSource().dataSource, { visibleRange: years("2024-01-01", "2024-04-01") });

      const month = "1 6 11 16 21 26";
      expect(labels().join(" ")).toBe(`${month} ${month} ${month} 1`);
    });

    it("marks odd days but never a month's last day at the 2-day step", () => {
      layOut();
      // 60 days, about 12.2 px a day: labels fit 2 days apart but not 1.
      mount(scriptedDataSource().dataSource, { visibleRange: years("2024-02-01", "2024-04-01") });

      // Neither 29 February nor 31 March, each the last day of its month.
      const february = "1 3 5 7 9 11 13 15 17 19 21 23 25 27";
      const march = "1 3 5 7 9 11 13 15 17 19 21 23 25 27 29";
      expect(labels().join(" ")).toBe(`${february} ${march} 1`);
    });

    it("takes the 10-day step, not the 5-day one, where labels fit 5 days apart but not 3", () => {
      layOut();
      // 120 days, about 6.1 px a day: 5 days is 30 px, 3 days 18 px, and a label needs 22.
      mount(scriptedDataSource().dataSource, { visibleRange: years("1955-01-01", "1955-05-01") });

      expect(labels().join(" ")).toBe("1 11 21 1 11 21 1 11 21 1 11 21 1");
    });

    it("takes the month step, not the 10-day one, where labels fit 10 days apart but not 8", () => {
      layOut();
      // 300 days, about 2.4 px a day: 10 days is 24 px, 8 days 19 px, and a label needs 22.
      mount(scriptedDataSource().dataSource, { visibleRange: years("1955-01-01", "1955-10-28") });

      expect(labels().join(" ")).toBe("Jan Feb Mar Apr May Jun Jul Aug Sep Oct");
    });
  });

  it("keeps the month in view named at the left edge when it began before the range", () => {
    layOut();
    mount(scriptedDataSource().dataSource, { visibleRange: years("1955-02-10", "1955-03-02") });

    expect(leftPercent(ticks("major")[0])).toBeCloseTo(0, 6);
  });

  it("slides the month in view out to the left as the next month's label comes up to it", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: {
        start: new Date("1955-02-28T12:00:00Z"),
        end: new Date("1955-03-20T12:00:00Z"),
      },
    });

    expect(labels("major")).toEqual(["Feb 1955", "Mar 1955"]);
    expect(leftPercent(ticks("major")[0])).toBeLessThan(0);
  });

  it("labels hours within a day, when the zoom bounds are overridden to allow an hour", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: years("1955-02-14", "1955-02-15"),
      zoomBounds: { minDurationMs: 60 * 60 * 1000, maxDurationMs: 365_250 * day },
    });

    expect(labels().join(" ")).toBe(
      "00:00 02:00 04:00 06:00 08:00 10:00 12:00 14:00 16:00 18:00 20:00 22:00 00:00",
    );
    expect(labels("major")).toEqual(["14 Feb 1955", "15 Feb 1955"]);
  });

  /** Turns the wheel over the Timeline, at the middle of its width. */
  function zoomIn() {
    container
      .querySelector(".chronographia-thread")
      ?.dispatchEvent(wheelEvent(widthPx / 2, { deltaY: -100 }));
  }

  /**
   * Where each label in a row would overlap the next one, taking a character to be at most
   * 0.6 em wide (10 px type, so 6 px), as digits and short month names are in common fonts.
   */
  function overlaps(kind: "minor" | "major"): string[] {
    const placed = ticks(kind).map((tick) => ({
      label: tick.textContent ?? "",
      leftPx: (leftPercent(tick) / 100) * widthPx,
    }));
    return placed.flatMap((tick, index) => {
      const next = placed[index + 1];
      if (!next || next.leftPx - tick.leftPx >= tick.label.length * 6) return [];
      return [
        `"${tick.label}" at ${tick.leftPx} px runs into "${next.label}" at ${next.leftPx} px`,
      ];
    });
  }

  it("never overlaps labels while zooming in from a millennium to an hour", () => {
    layOut();
    const hour = 60 * 60 * 1000;
    mount(scriptedDataSource().dataSource, {
      visibleRange: years("1000-01-01", "2000-01-01"),
      zoomBounds: { minDurationMs: hour, maxDurationMs: 365_250 * day },
    });

    // Each turn zooms in to 0.8 of the duration, so 72 turns reach the hour and stay there.
    const seen = new Set<string>();
    for (let turn = 0; turn <= 72; turn += 1) {
      expect(ticks().length).toBeGreaterThan(0);
      expect([...overlaps("minor"), ...overlaps("major")]).toEqual([]);
      for (const label of labels()) seen.add(label ?? "");
      zoomIn();
    }
    // The zoom passed through centuries, months, days and minutes on its way.
    expect(seen).toContain("1500");
    expect(seen).toContain("Mar");
    expect(seen).toContain("14");
    const minutes = [...seen].filter(
      (label) => /^\d\d:\d\d$/.test(label) && !label.endsWith(":00"),
    );
    expect(minutes).not.toEqual([]);
  });

  it("gives major and minor ticks distinct classes, and leaves their labels' look to CSS", () => {
    layOut();
    mount(scriptedDataSource().dataSource, { visibleRange: years("1955-02-10", "1955-03-02") });

    const all = [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick")];
    expect(all).toHaveLength(ticks("minor").length + ticks("major").length);
    expect(ticks("minor").some((tick) => tick.matches(".chronographia-axis-tick-major"))).toBe(
      false,
    );
    for (const tick of all) {
      const label = tick.querySelector<HTMLElement>(".chronographia-axis-label");
      expect(label?.textContent).toBe(tick.textContent);
      expect(label?.getAttribute("style")).toBeNull();
    }
  });

  it("reuses its tick elements when panned, rather than creating new ones", () => {
    layOut();
    mount(scriptedDataSource().dataSource);
    const before = new Set(ticks());

    // Dragging left by 36.5 px pans by 365 days, to 1931-01-01 to 1951-01-01.
    const thread = container.querySelector(".chronographia-thread");
    thread?.dispatchEvent(pointer("pointerdown", 400));
    thread?.dispatchEvent(pointer("pointermove", 363.5));
    thread?.dispatchEvent(pointer("pointerup", 363.5));

    expect(labels()[0]).toBe("1931");
    expect(ticks().every((tick) => before.has(tick))).toBe(true);
  });

  it("draws no ticks while the Timeline has no width, and draws them once it is laid out", () => {
    const resize = observeResizes();
    mount(scriptedDataSource().dataSource);
    expect(ticks()).toEqual([]);

    layOut();
    resize();

    expect(labels()[0]).toBe("1930");
  });

  it("relabels the axis for its new width when the Timeline is resized", () => {
    const resize = observeResizes();
    layOut();
    mount(scriptedDataSource().dataSource);
    expect(labels()).toHaveLength(21);

    // At half the width a year is 18 px, too narrow for "1930", so every other year is kept.
    vi.restoreAllMocks();
    layOut(widthPx / 2);
    resize();

    expect(labels().join(" ")).toBe("1930 1932 1934 1936 1938 1940 1942 1944 1946 1948 1950");
  });

  it("labels years 0 to 99 as themselves, not as 1900 to 1999", () => {
    layOut(800);
    mount(scriptedDataSource().dataSource, { visibleRange: years("0050-01-01", "0052-01-01") });

    expect(labels("major")).toEqual(["50", "51", "52"]);
    // 50 and 51 are common years: 365 days each.
    expect(leftPercent(ticks("major")[1])).toBeCloseTo(50, 6);
  });

  // The supported time range is the whole calendar years JS Date can hold: from the start of
  // year -271820 to the end of year 275759. JS Date's own limits fall in April -271821 and
  // September 275760.
  const earliestSupported = new Date("-271820-01-01T00:00:00Z");
  const latestSupported = new Date("+275760-01-01T00:00:00Z");
  const yearsFromEarliestSupported = {
    start: earliestSupported,
    end: new Date("-100000-01-01T00:00:00Z"),
  };

  function dragRoot(from: number, to: number) {
    const root = container.querySelector(".chronographia-timeline");
    root?.dispatchEvent(pointer("pointerdown", from));
    root?.dispatchEvent(pointer("pointermove", to));
    root?.dispatchEvent(pointer("pointerup", to));
  }

  it("labels the years in a range that starts at the earliest supported moment", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: yearsFromEarliestSupported,
      zoomBounds: { minDurationMs: day, maxDurationMs: 2 * 8.64e15 },
    });

    expect(labels().join(" ")).toBe(
      "-260000 -240000 -220000 -200000 -180000 -160000 -140000 -120000 -100000",
    );
  });

  it("stops panning at the earliest supported moment", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: yearsFromEarliestSupported,
      zoomBounds: { minDurationMs: day, maxDurationMs: 2 * 8.64e15 },
    });

    // Dragging right by a tenth of the width would reveal earlier time.
    dragRoot(100, 100 + widthPx / 10);

    expect(labels().join(" ")).toBe(
      "-260000 -240000 -220000 -200000 -180000 -160000 -140000 -120000 -100000",
    );
  });

  it("names the first supported month in full at the earliest supported moment", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: {
        start: earliestSupported,
        end: new Date(earliestSupported.getTime() + 30 * day),
      },
    });

    expect(labels().join(" ")).toBe(
      "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31",
    );
    expect(labels("major")).toEqual(["Jan -271820"]);
  });

  it("marks the days of the last supported month up to the latest supported moment", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: { start: new Date(latestSupported.getTime() - 20 * day), end: latestSupported },
    });

    expect(labels().join(" ")).toBe(
      "12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 1",
    );
    expect(labels("major")).toEqual(["Dec 275759", "Jan 275760"]);
  });

  it("stops panning at the latest supported moment", () => {
    layOut();
    mount(scriptedDataSource().dataSource, {
      visibleRange: { start: new Date(latestSupported.getTime() - 20 * day), end: latestSupported },
    });

    // Dragging left by a tenth of the width would reveal later time.
    dragRoot(400, 400 - widthPx / 10);

    expect(labels().join(" ")).toBe(
      "12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 1",
    );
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

describe("Loading windows as the viewer pans and zooms", () => {
  // As for panning, the Timeline is laid out at 730.5 px, so one pixel is 10 days at first, and
  // dragging across the whole width pans by the whole 7305-day range.
  const widthPx = 730.5;

  function layOut() {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx, 400),
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function thread(): HTMLElement {
    const element = container.querySelector<HTMLElement>(".chronographia-thread");
    if (!element) throw new Error("No Thread rendered");
    return element;
  }

  /** Drags across the Thread from one horizontal position to others, then lets go. */
  function drag(...clientXs: number[]) {
    const [from, ...to] = clientXs;
    if (from === undefined) throw new Error("drag needs a starting position");
    thread().dispatchEvent(pointer("pointerdown", from));
    for (const x of to) thread().dispatchEvent(pointer("pointermove", x));
    thread().dispatchEvent(pointer("pointerup", to.at(-1) ?? from));
  }

  /** Drags left across the whole width `times` times, panning later by 7305 days each time. */
  function panLaterByWholeRanges(times: number) {
    for (let i = 0; i < times; i++) drag(widthPx, widthPx / 2, 0);
  }

  /** Turns the wheel over the Thread; a positive deltaY zooms out. */
  function wheel(clientX: number, deltaY: number) {
    thread().dispatchEvent(wheelEvent(clientX, { deltaY }));
  }

  /** Whether the windows requested so far, together, cover the stretch from `start` to `end`. */
  function requestedWindowsCover(
    fake: ReturnType<typeof scriptedDataSource>,
    start: Date,
    end: Date,
  ): boolean {
    const windows = fake.requests
      .map(({ request }) => request.window)
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    let coveredUpToMs = start.getTime();
    for (const { start: windowStart, end: windowEnd } of windows) {
      if (windowStart.getTime() > coveredUpToMs) break;
      coveredUpToMs = Math.max(coveredUpToMs, windowEnd.getTime());
    }
    return coveredUpToMs >= end.getTime();
  }

  function axisLabels(): (string | null)[] {
    return [...container.querySelectorAll(".chronographia-axis-tick")].map(
      (tick) => tick.textContent,
    );
  }

  function renderedIds(): (string | undefined)[] {
    return renderedItems().map((element) => element.dataset.itemId);
  }

  /** First flown 2000-01-01: 3652 days into 1990-01-01 to 2010-01-01. */
  const millennial = item({
    id: "millennial",
    milestones: { "first-flight": { date: "2000-01-01" } },
  });

  it("asks for a window covering the stretch a pan brings into view", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items: [] });
    await settle();

    // Three whole ranges later: 1990-01-01 to 2010-01-01 (7305 days is 20 calendar years).
    panLaterByWholeRanges(3);

    expect(fake.requests.length).toBeGreaterThan(1);
    expect(
      requestedWindowsCover(
        fake,
        new Date("1990-01-01T00:00:00Z"),
        new Date("2010-01-01T00:00:00Z"),
      ),
    ).toBe(true);
    for (const { request } of fake.requests) {
      expect(request.thread).toEqual({ kind: "main-view" });
    }
  });

  it("renders the Items of a window when its response arrives, beside those already drawn", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items: [spitfire] });
    await settle();

    panLaterByWholeRanges(3);
    expect(renderedIds()).toEqual(["spitfire"]);
    for (const pending of fake.requests.slice(1)) {
      const { start, end } = pending.request.window;
      const inWindow = start <= new Date("2000-01-01") && new Date("2000-01-01") < end;
      pending.respond({ items: inWindow ? [millennial] : [] });
    }
    await settle();

    expect(renderedIds()).toEqual(["spitfire", "millennial"]);
    expect(
      leftPercent(renderedItems().find((element) => element.dataset.itemId === "millennial")),
    ).toBeCloseTo((3652 / 7305) * 100, 6);
  });

  it("draws an Item once when several windows return it", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items: [spitfire] });
    await settle();

    panLaterByWholeRanges(3);
    // A Lineage Thread's Root comes with every window, wherever it is placed.
    for (const pending of fake.requests.slice(1)) pending.respond({ items: [spitfire] });
    await settle();

    expect(renderedIds()).toEqual(["spitfire"]);
  });

  it("asks for no stretch it has already asked for when the viewer pans back", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    panLaterByWholeRanges(1);
    const requestsAfterPanning = fake.requests.length;

    // Back to where it began, and forward again.
    drag(0, widthPx / 2, widthPx);
    drag(widthPx, widthPx / 2, 0);

    expect(fake.requests).toHaveLength(requestsAfterPanning);
  });

  it("asks for the stretches a zoom out brings into view, and for nothing when zooming in", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);

    wheel(365.25, -300);
    expect(fake.requests).toHaveLength(1);

    // 1000 px of wheel zooms out by 1.25^10, about 9.3 times, around the middle: to more than
    // 90 years either side of 1940.
    wheel(365.25, 1300);

    expect(fake.requests.length).toBeGreaterThan(1);
    expect(
      requestedWindowsCover(
        fake,
        new Date("1850-01-01T00:00:00Z"),
        new Date("2030-01-01T00:00:00Z"),
      ),
    ).toBe(true);
  });

  it("stays interactive while a request is pending", async () => {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items: [spitfire] });
    await settle();
    panLaterByWholeRanges(1);
    expect(fake.lastRequest()).not.toBe(fake.requests[0]);

    // With that request still pending, the viewer pans back and zooms in on the Spitfire.
    drag(0, widthPx / 2, widthPx);
    expect(axisLabels()[0]).toBe("1930");
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireLeft, 6);
    wheel(225.5, -100);
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireLeft, 6);
    expect(axisLabels()[0]).not.toBe("1930");

    // A click on the Spitfire opens its Card.
    const spitfireElement = renderedItems()[0];
    if (!spitfireElement) throw new Error("The Spitfire is not rendered");
    spitfireElement.dispatchEvent(pointer("pointerdown", 225.5));
    spitfireElement.dispatchEvent(pointer("pointerup", 225.5));
    spitfireElement.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 225.5 }));
    expect(container.querySelector(".chronographia-card")?.textContent).toContain(
      "Title of spitfire",
    );
  });

  it("aborts every pending request when destroyed", () => {
    layOut();
    const fake = scriptedDataSource();
    const mounted = mount(fake.dataSource);
    panLaterByWholeRanges(3);

    mounted.destroy();

    expect(fake.requests.length).toBeGreaterThan(1);
    for (const { request } of fake.requests) expect(request.signal.aborted).toBe(true);
  });

  it("asks only for windows within the time bounds", async () => {
    layOut();
    const fake = scriptedDataSource();
    const timeBounds = {
      start: new Date("1925-06-01T00:00:00Z"),
      end: new Date("1975-06-01T00:00:00Z"),
    };
    mount(fake.dataSource, { timeBounds });

    panLaterByWholeRanges(3);
    wheel(365.25, 1000);

    for (const { request } of fake.requests) {
      expect(request.window.start.getTime()).toBeGreaterThanOrEqual(timeBounds.start.getTime());
      expect(request.window.end.getTime()).toBeLessThanOrEqual(timeBounds.end.getTime());
    }
    expect(requestedWindowsCover(fake, timeBounds.start, timeBounds.end)).toBe(true);
  });

  it("asks for valid windows at the edges of the supported time range", () => {
    layOut();
    const fake = scriptedDataSource();
    const earliest = new Date("-271820-01-01T00:00:00Z");
    const latest = new Date("+275760-01-01T00:00:00Z");
    mount(fake.dataSource, {
      visibleRange: { start: earliest, end: new Date(earliest.getTime() + 30 * day) },
    });
    wheel(0, 100_000);
    drag(0, widthPx / 2, widthPx, widthPx * 2, -widthPx * 1000);

    for (const { request } of fake.requests) {
      expect(request.window.start.getTime()).toBeGreaterThanOrEqual(earliest.getTime());
      expect(request.window.end.getTime()).toBeLessThanOrEqual(latest.getTime());
    }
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
    const event = wheelEvent(clientX, { deltaY, ...fields });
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

  it("zooms the axis with the Items, naming only the years still in view", async () => {
    await mountWithItems();

    // Zooming in on the Hurricane at 1940-01-01, mid-range, leaves its first and last years
    // out. At about 6.5 years across, the minor ticks mark months and the major ticks years.
    wheel(365.2, -500);

    const ticks = [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick-major")];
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
});

describe("Cards", () => {
  /** A Hurricane first flown 1935-11-06, beside the Spitfire. */
  const hurricane = item({
    id: "hurricane",
    milestones: { "first-flight": { date: "1935-11-06" } },
  });

  async function mountWithItems(
    items: readonly Item[],
    options: { renderCard?: TimelineOptions["renderCard"] } = {},
  ) {
    const fake = scriptedDataSource();
    mount(fake.dataSource, options);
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
    await mountWithItems([spitfire, hurricane]);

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
    await mountWithItems([spitfire, hurricane]);
    click(renderedItem("spitfire"));

    click(renderedItem("hurricane"));

    expect(openCard().querySelector(".chronographia-card-title")?.textContent).toBe(
      "Title of hurricane",
    );
  });

  it("closes the Card through its close control", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    const close = openCard().querySelector<HTMLButtonElement>("button.chronographia-card-close");
    if (!close) throw new Error("The Card has no close control");
    expect(close.getAttribute("aria-label")).toBe("Close");
    click(close);

    expect(cards()).toHaveLength(0);
  });

  it("closes the Card when the viewer presses Escape", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

    expect(cards()).toHaveLength(0);
  });

  it("keeps the Card open when the viewer presses another key", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));

    expect(cards()).toHaveLength(1);
  });

  it("closes the Card on a click outside the Timeline", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    click(document.body);

    expect(cards()).toHaveLength(0);
  });

  it("closes the Card on a click on the Timeline away from any Item", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    click(container.querySelector(".chronographia-thread") ?? container);

    expect(cards()).toHaveLength(0);
  });

  it("keeps the Card open on a click inside it", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    click(openCard().querySelector(".chronographia-card-description") ?? container);

    expect(cards()).toHaveLength(1);
  });

  it("does not open a Card when a drag starts on an Item", async () => {
    await mountWithItems([spitfire]);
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
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));
    const thread = container.querySelector(".chronographia-thread") ?? container;

    thread.dispatchEvent(pointer("pointerdown", 100));
    thread.dispatchEvent(pointer("pointermove", 140));
    thread.dispatchEvent(pointer("pointerup", 140));
    thread.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

    expect(cards()).toHaveLength(1);
  });

  it("opens the Card for an Item clicked while the pointer is captured by the Timeline", async () => {
    await mountWithItems([spitfire]);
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
      await mountWithItems([spitfire]);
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
    await mountWithItems([spitfire, meteor]);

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
      await mountWithItems([meteor]);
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
      await mountWithItems([spitfire]);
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
      await mountWithItems([spitfire]);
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
      await mountWithItems([spitfire, meteor]);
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
          // The library sets only where the Card is, how tall it may be and that its scrolling
          // stays inside it, never how it looks.
          const inlineProperties = Array.from({ length: card.style.length }, (_, i) =>
            card.style.item(i),
          );
          expect([
            "bottom",
            "left",
            "max-height",
            "overscroll-behavior",
            "position",
            "right",
            "top",
          ]).toEqual(expect.arrayContaining(inlineProperties));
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

  describe("with a host Card renderer", () => {
    it("shows what the host renders for the clicked Item inside the library's Card", async () => {
      await mountWithItems([spitfire], {
        renderCard: ({ item }) => {
          const heading = document.createElement("h2");
          heading.className = "host-card-heading";
          heading.textContent = `Host card for ${item.title}`;
          return heading;
        },
      });

      click(renderedItem("spitfire"));

      const card = openCard();
      expect(card.querySelector(".host-card-heading")?.textContent).toBe(
        "Host card for Title of spitfire",
      );
      expect(card.querySelector(".chronographia-card-title")).toBeNull();
    });

    it("keeps the library's close control and placement around the host's content", async () => {
      await mountWithItems([spitfire], {
        renderCard: () => document.createTextNode("Host content"),
      });

      click(renderedItem("spitfire"));

      const card = openCard();
      expect(card.textContent).toContain("Host content");
      expect(card.style.position).toBe("absolute");
      // The Spitfire sits 2255 days into the range, in its left half, so the Card extends right.
      expect(leftPercent(card)).toBeCloseTo((2255 * 100) / 7305, 6);
      card.querySelector<HTMLElement>(".chronographia-card-close")?.click();
      expect(cards()).toHaveLength(0);
    });

    it("shows several nodes the host returns in a fragment", async () => {
      await mountWithItems([spitfire], {
        renderCard: ({ item }) => {
          const fragment = document.createDocumentFragment();
          const first = document.createElement("p");
          first.textContent = item.id;
          const second = document.createElement("p");
          second.textContent = item.description;
          fragment.append(first, second);
          return fragment;
        },
      });

      click(renderedItem("spitfire"));

      expect([...openCard().querySelectorAll("p")].map((p) => p.textContent)).toEqual([
        "spitfire",
        "Description of spitfire",
      ]);
    });

    it("renders the new Item when another Item's Card replaces an open one", async () => {
      const rendered: string[] = [];
      await mountWithItems([spitfire, hurricane], {
        renderCard: ({ item }) => {
          rendered.push(item.id);
          return document.createTextNode(`Host card for ${item.id}`);
        },
      });
      click(renderedItem("spitfire"));

      click(renderedItem("hurricane"));

      expect(rendered).toEqual(["spitfire", "hurricane"]);
      expect(openCard().textContent).toContain("Host card for hurricane");
      expect(openCard().textContent).not.toContain("Host card for spitfire");
    });

    it("gives the host its own keys under data unchanged", async () => {
      const hostData = { slug: "spitfire-slug", tags: ["fighter"], nested: { rank: 1 } };
      const received: unknown[] = [];
      await mountWithItems([{ ...spitfire, data: hostData }], {
        renderCard: ({ item }) => {
          received.push(item.data);
          return document.createTextNode("Host content");
        },
      });

      click(renderedItem("spitfire"));

      expect(received).toHaveLength(1);
      expect(received[0]).toBe(hostData);
      expect(received[0]).toEqual({
        slug: "spitfire-slug",
        tags: ["fighter"],
        nested: { rank: 1 },
      });
    });

    // The library does not load Item Details yet; "Item Details on Card open" (#17) adds them
    // to what the renderer is given and renders the open Card again when they arrive.
    it.todo("renders the open Card again with its Item Details once they arrive");
  });

  describe("scrolling with the wheel", () => {
    // The Timeline is laid out 730.5 px wide, so a wheel over it would zoom, and the
    // Spitfire's place shows whether the visible range changed.
    let style: HTMLStyleElement;

    async function openSpitfireCard(
      options: { renderCard?: TimelineOptions["renderCard"] } = {},
    ): Promise<HTMLElement> {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, 730.5, 400),
      );
      await mountWithItems([spitfire], options);
      click(renderedItem("spitfire"));
      return openCard();
    }

    /**
     * Gives `element` the scroll geometry a browser would lay it out with: `contentPx` of
     * content in a `boxPx` tall box, scrolled down by `scrolledPx`. happy-dom does no layout.
     */
    function layOutScroll(
      element: Element,
      geometry: { boxPx: number; contentPx: number; scrolledPx: number },
    ) {
      Object.defineProperties(element, {
        clientHeight: { configurable: true, value: geometry.boxPx },
        scrollHeight: { configurable: true, value: geometry.contentPx },
        scrollTop: { configurable: true, value: geometry.scrolledPx },
      });
    }

    /** Turns the wheel over `target`; a positive deltaY scrolls down. */
    function wheel(target: Element, deltaY: number, fields: WheelEventInit = {}): WheelEvent {
      const event = wheelEvent(fields.clientX ?? 225.5, { deltaY, ...fields });
      target.dispatchEvent(event);
      return event;
    }

    function description(card: HTMLElement): Element {
      const element = card.querySelector(".chronographia-card-description");
      if (!element) throw new Error("The Card has no description");
      return element;
    }

    beforeEach(() => {
      // As a host's CSS would, the Card scrolls content taller than it. Set by its longhand,
      // because happy-dom does not expand the overflow shorthand into it as a browser does.
      style = document.createElement("style");
      style.textContent = ".chronographia-card { overflow-y: auto; }";
      document.head.append(style);
    });

    afterEach(() => {
      vi.restoreAllMocks();
      style.remove();
    });

    it("leaves a wheel over an overflowing Card to scroll its content, without zooming", async () => {
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 100 });

      // Not prevented, so the browser scrolls the Card's content.
      expect(wheel(description(card), 100).defaultPrevented).toBe(false);
      expect(wheel(description(card), -100).defaultPrevented).toBe(false);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("does nothing with a wheel up over a Card scrolled to the top", async () => {
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 0 });

      // Prevented, so the page does not scroll either.
      expect(wheel(description(card), -100).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("does nothing with a wheel down over a Card scrolled to the bottom", async () => {
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 300 });

      expect(wheel(description(card), 100).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("does nothing with a wheel over a Card whose content fits", async () => {
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 200, scrolledPx: 0 });

      expect(wheel(description(card), 100).defaultPrevented).toBe(true);
      expect(wheel(description(card), -100).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("does nothing with a wheel over a Card the host's CSS does not let scroll", async () => {
      style.textContent = ".chronographia-card { overflow-y: hidden; }";
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 100 });

      expect(wheel(description(card), 100).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("does nothing with a sideways wheel over a Card that does not scroll sideways", async () => {
      const card = await openSpitfireCard();
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 100 });

      expect(wheel(description(card), 0, { deltaX: 50 }).defaultPrevented).toBe(true);
    });

    it("leaves a wheel over a scrolling part of the host's Card content to scroll it", async () => {
      const card = await openSpitfireCard({
        renderCard: () => {
          const list = document.createElement("div");
          list.className = "host-list";
          list.style.overflowY = "auto";
          list.append(document.createElement("p"));
          return list;
        },
      });
      // The Card itself fits, but the host's list inside it scrolls.
      layOutScroll(card, { boxPx: 200, contentPx: 200, scrolledPx: 0 });
      const list = card.querySelector(".host-list");
      if (!list) throw new Error("The host's content is not in the Card");
      layOutScroll(list, { boxPx: 100, contentPx: 300, scrolledPx: 0 });
      const paragraph = list.querySelector("p") ?? list;

      expect(wheel(paragraph, 100).defaultPrevented).toBe(false);
      // The list is at its top and the Card fits, so a wheel up has nothing to scroll.
      expect(wheel(paragraph, -100).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("leaves a wheel over a scrolling part inside a shadow root in the host's content to scroll it", async () => {
      let scroller: HTMLElement | undefined;
      const card = await openSpitfireCard({
        renderCard: () => {
          const host = document.createElement("div");
          const shadow = host.attachShadow({ mode: "open" });
          scroller = document.createElement("div");
          scroller.style.overflowY = "auto";
          scroller.append(document.createElement("p"));
          shadow.append(scroller);
          return host;
        },
      });
      if (!scroller) throw new Error("The host's content was not rendered");
      const paragraph = scroller.querySelector("p") ?? scroller;
      // Composed, as a browser's wheel events are, so they cross out of the shadow root.
      const wheelInShadow = (deltaY: number) => wheel(paragraph, deltaY, { composed: true });

      // The Card fits, but the scroller in the shadow root has room below.
      layOutScroll(card, { boxPx: 200, contentPx: 200, scrolledPx: 0 });
      layOutScroll(scroller, { boxPx: 100, contentPx: 300, scrolledPx: 0 });
      expect(wheelInShadow(100).defaultPrevented).toBe(false);
      expect(wheelInShadow(-100).defaultPrevented).toBe(true);

      // The scroller is at its bottom, but the Card around it has room below.
      layOutScroll(card, { boxPx: 200, contentPx: 500, scrolledPx: 0 });
      layOutScroll(scroller, { boxPx: 100, contentPx: 300, scrolledPx: 200 });
      expect(wheelInShadow(100).defaultPrevented).toBe(false);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("scrolls sideways within a right-to-left Card, whose scrollLeft runs negative", async () => {
      style.textContent = ".chronographia-card { overflow-x: auto; direction: rtl; }";
      const card = await openSpitfireCard();
      // 300 px of content in a 200 px box, so scrollLeft runs from 0 (at the start, on the
      // right) down to -100 (at the end, on the left).
      const layOutSideways = (scrolledPx: number) =>
        Object.defineProperties(card, {
          clientWidth: { configurable: true, value: 200 },
          scrollWidth: { configurable: true, value: 300 },
          scrollLeft: { configurable: true, value: scrolledPx },
        });

      layOutSideways(0);
      // At the start, a wheel right (towards the start) has nothing to scroll; left does.
      expect(wheel(description(card), 0, { deltaX: 50 }).defaultPrevented).toBe(true);
      expect(wheel(description(card), 0, { deltaX: -50 }).defaultPrevented).toBe(false);

      layOutSideways(-100);
      // At the end, a wheel left has nothing to scroll; right does.
      expect(wheel(description(card), 0, { deltaX: -50 }).defaultPrevented).toBe(true);
      expect(wheel(description(card), 0, { deltaX: 50 }).defaultPrevented).toBe(false);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    });

    it("keeps a wheel gesture that reaches the Card's end from scrolling the page", async () => {
      const card = await openSpitfireCard();

      expect(card.style.overscrollBehavior).toBe("contain");
    });

    it("still zooms with a wheel over the Timeline outside the open Card", async () => {
      await openSpitfireCard();
      const thread = container.querySelector(".chronographia-thread") ?? container;

      // Zooming in around a point right of the Spitfire moves it left.
      expect(wheel(thread, -100, { clientX: 500 }).defaultPrevented).toBe(true);
      expect(leftPercent(renderedItem("spitfire"))).toBeLessThan(spitfireLeft - 1);
    });
  });

  it("does not pan the Timeline on a drag inside the Card, and leaves its text selectable", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 730.5, 400),
    );
    try {
      await mountWithItems([spitfire]);
      click(renderedItem("spitfire"));
      const text = openCard().querySelector(".chronographia-card-description") ?? container;

      const press = pointer("pointerdown", 300);
      text.dispatchEvent(press);
      text.dispatchEvent(pointer("pointermove", 200));
      text.dispatchEvent(pointer("pointerup", 200));

      // Not prevented, so the browser selects the text the pointer moves across.
      expect(press.defaultPrevented).toBe(false);
      expect(leftPercent(renderedItem("spitfire"))).toBeCloseTo(spitfireLeft, 6);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("removes an open Card when the Timeline is destroyed", async () => {
    await mountWithItems([spitfire]);
    click(renderedItem("spitfire"));

    timeline?.destroy();
    timeline = undefined;

    expect(container.childNodes).toHaveLength(0);
  });
});

describe("Stacking Items", () => {
  // happy-dom does no layout, so the test lays the Timeline out at 730.5 px across the default
  // 7305-day range, one pixel to 10 days, and gives each Item the box the host's CSS would:
  // 96 px wide, so it covers 960 days, and 60 px tall.
  let widthPx = 730.5;
  /** How much wider the Timeline is than its content, where a vertical scrollbar takes room. */
  let scrollbarPx = 0;
  const itemWidthPx = 96;
  const itemHeightPx = 60;

  /** First flown 1935-11-06, 120 days before the Spitfire: their boxes overlap. */
  const hurricane = item({
    id: "hurricane",
    milestones: { "first-flight": { date: "1935-11-06" } },
  });
  /** First flown 1943-03-05, over 2500 days after the Spitfire: their boxes are far apart. */
  const meteor = item({ id: "meteor", milestones: { "first-flight": { date: "1943-03-05" } } });

  /**
   * Lays the Timeline out 400 px tall, `widthPx` wide, with each Item's box at the height its
   * Tier puts it, less however far the Timeline is scrolled down.
   */
  function layOut() {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains("chronographia-item")) {
        const scrolledPx = this.closest(".chronographia-timeline")?.scrollTop ?? 0;
        const topPx = Number.parseFloat(this.style.top || "0") - scrolledPx;
        return new DOMRect(0, topPx, itemWidthPx, itemHeightPx);
      }
      if (this.classList.contains("chronographia-timeline"))
        return new DOMRect(0, 0, widthPx + scrollbarPx, 400);
      return new DOMRect(0, 0, widthPx, 400);
    });
  }

  afterEach(() => {
    widthPx = 730.5;
    scrollbarPx = 0;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function mountWithItems(...items: Item[]) {
    layOut();
    const fake = scriptedDataSource();
    mount(fake.dataSource);
    fake.lastRequest().respond({ items });
    await settle();
    return fake;
  }

  /** How far below the top of the Thread each drawn Item sits, by id. */
  function tops(): Record<string, string> {
    return Object.fromEntries(
      renderedItems().map((element) => [element.dataset.itemId, element.style.top]),
    );
  }

  it("places Items close in time in different Tiers, and Items far apart in the same Tier", async () => {
    await mountWithItems(spitfire, meteor, hurricane);

    // In time order, the Hurricane takes the first Tier, and the Spitfire, which its box would
    // overlap, the next one down. The Meteor clears the Hurricane, so it shares the first Tier.
    expect(tops()).toEqual({ hurricane: "0px", spitfire: "60px", meteor: "0px" });
  });

  function thread(): HTMLElement {
    const element = container.querySelector<HTMLElement>(".chronographia-thread");
    if (!element) throw new Error("No Thread rendered");
    return element;
  }

  /** Drags across the Thread from one horizontal position to others, then lets go. */
  function drag(...clientXs: number[]) {
    const [from, ...to] = clientXs;
    if (from === undefined) throw new Error("drag needs a starting position");
    thread().dispatchEvent(pointer("pointerdown", from));
    for (const x of to) thread().dispatchEvent(pointer("pointermove", x));
    thread().dispatchEvent(pointer("pointerup", to.at(-1) ?? from));
  }

  /** Turns the wheel over the Thread; a negative deltaY zooms in. */
  function wheel(clientX: number, deltaY: number) {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY });
    // happy-dom's WheelEvent leaves out the MouseEvent fields a browser's has.
    Object.defineProperty(event, "clientX", { value: clientX });
    thread().dispatchEvent(event);
  }

  it("keeps each Item in its Tier while the Timeline pans", async () => {
    await mountWithItems(spitfire, meteor, hurricane);

    drag(400, 300, 100, 500, 650);

    expect(tops()).toEqual({ hurricane: "0px", spitfire: "60px", meteor: "0px" });
  });

  it("keeps the drawn Items in their Tiers when a window's Items arrive while panning", async () => {
    const fake = await mountWithItems(spitfire, hurricane);
    // Dragging right across the whole width brings earlier time into view, which is asked for.
    drag(0, 300, widthPx);
    const pending = fake.lastRequest();
    expect(pending).not.toBe(fake.requests[0]);

    // First flown 1935-08-01, 97 days before the Hurricane: stacked from scratch, it would take
    // the first Tier and push the Hurricane and the Spitfire down.
    const gladiator = item({
      id: "gladiator",
      milestones: { "first-flight": { date: "1935-08-01" } },
    });
    pending.respond({ items: [gladiator] });
    await settle();

    expect(tops()).toEqual({ hurricane: "0px", spitfire: "60px", gladiator: "120px" });

    // A zoom stacks every Item anew, in time order.
    wheel(0, -1);
    expect(tops()).toEqual({ gladiator: "0px", hurricane: "60px", spitfire: "120px" });
  });

  it("stacks Items anew when a zoom brings them apart", async () => {
    await mountWithItems(spitfire, meteor, hurricane);

    // 1000 px of wheel zooms in by 1.25^10, about 9.3 times, around the Spitfire at 225.5 px.
    // The 120 days between it and the Hurricane are then about 112 px, more than a box.
    wheel(225.5, -1000);

    expect(tops()).toEqual({ hurricane: "0px", spitfire: "0px", meteor: "0px" });
  });

  it("stacks Items anew when the Timeline is resized", async () => {
    // Stands in for the browser's ResizeObserver, which happy-dom never fires.
    const callbacks: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    await mountWithItems(spitfire, meteor, hurricane);

    // Ten times as wide, the 120 days between the Hurricane and the Spitfire are 120 px.
    widthPx = 7305;
    for (const callback of callbacks) callback();

    expect(tops()).toEqual({ hurricane: "0px", spitfire: "0px", meteor: "0px" });
  });

  it("makes the Thread as tall as its Tiers, anew whenever it restacks", async () => {
    await mountWithItems(spitfire, meteor, hurricane);
    // Two Tiers of 60 px boxes.
    expect(thread().style.height).toBe("120px");

    wheel(225.5, -1000);

    // One Tier once the zoom brings the Items apart.
    expect(thread().style.height).toBe("60px");
  });

  it("moves an open Card with its Item when a zoom moves the Item to another Tier", async () => {
    await mountWithItems(spitfire, meteor, hurricane);
    const spitfireElement = renderedItems().find(
      (element) => element.dataset.itemId === "spitfire",
    );
    if (!spitfireElement) throw new Error("The Spitfire is not rendered");
    spitfireElement.dispatchEvent(pointer("pointerdown", 230));
    spitfireElement.dispatchEvent(pointer("pointerup", 230));
    spitfireElement.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    const card = container.querySelector<HTMLElement>(".chronographia-card");
    // Below the Spitfire's box, which sits in the second Tier, 60 to 120 px down.
    expect(card?.style.top).toBe("120px");

    wheel(225.5, -1000);

    // The Spitfire has moved up to the first Tier, and its Card with it.
    expect(card?.style.top).toBe("60px");
  });

  describe("when the Threads are taller than the Timeline", () => {
    function timelineRoot(): HTMLElement {
      const element = container.querySelector<HTMLElement>(".chronographia-timeline");
      if (!element) throw new Error("No Timeline rendered");
      return element;
    }

    it("fills the height its container is given, and scrolls vertically within it", async () => {
      await mountWithItems(spitfire, meteor, hurricane);

      const root = timelineRoot();
      expect(root.style.height).toBe("100%");
      expect(root.style.overflowY).toBe("auto");
      // Items panned out of the visible range stay hidden rather than scrolling into view.
      expect(root.style.overflowX).toBe("hidden");
    });

    it("keeps the axis pinned at the top while the Threads scroll", async () => {
      await mountWithItems(spitfire, meteor, hurricane);

      const axis = container.querySelector<HTMLElement>(".chronographia-axis");
      expect(axis?.style.position).toBe("sticky");
      expect(axis?.style.top).toBe("0px");
    });

    /** Drags across the Thread through the given pointer positions, then lets go. */
    function dragThrough(...points: (readonly [clientX: number, clientY: number])[]) {
      const [from, ...to] = points;
      if (!from) throw new Error("dragThrough needs a starting position");
      const send = (type: string, [clientX, clientY]: readonly [number, number]) =>
        thread().dispatchEvent(pointer(type, clientX, { clientY }));
      send("pointerdown", from);
      for (const point of to) send("pointermove", point);
      send("pointerup", to.at(-1) ?? from);
    }

    it("scrolls vertically as the pointer drags up or down, while still panning across", async () => {
      await mountWithItems(spitfire, meteor, hurricane);
      const spitfireLeft = leftPercent(
        renderedItems().find((element) => element.dataset.itemId === "spitfire"),
      );

      // Up 50 px and left 73.05 px, a tenth of the width: the Threads follow the pointer up,
      // and time moves left by a tenth of the visible range.
      dragThrough([400, 200], [360, 170], [326.95, 150]);
      expect(timelineRoot().scrollTop).toBe(50);
      expect(
        leftPercent(renderedItems().find((element) => element.dataset.itemId === "spitfire")),
      ).toBeCloseTo(spitfireLeft - 10);

      // Down 20 px, straight: the Threads follow the pointer back down.
      dragThrough([300, 100], [300, 120]);
      expect(timelineRoot().scrollTop).toBe(30);
    });

    it("still opens an Item's Card on a click without dragging", async () => {
      await mountWithItems(spitfire, meteor, hurricane);
      const spitfireElement = renderedItems().find(
        (element) => element.dataset.itemId === "spitfire",
      );
      if (!spitfireElement) throw new Error("The Spitfire is not rendered");

      spitfireElement.dispatchEvent(pointer("pointerdown", 230, { clientY: 100 }));
      spitfireElement.dispatchEvent(pointer("pointermove", 231, { clientY: 102 }));
      spitfireElement.dispatchEvent(pointer("pointerup", 231, { clientY: 102 }));
      spitfireElement.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));

      expect(container.querySelector(".chronographia-card")?.getAttribute("aria-label")).toBe(
        "Title of spitfire",
      );
    });

    it("opens a Card beside its Item in a scrolled Timeline, and scrolls it along with the Item", async () => {
      await mountWithItems(spitfire, meteor, hurricane);
      // Up 30 px: the Spitfire's box, 60 to 120 px down its Thread, shows 30 to 90 px down.
      dragThrough([500, 200], [500, 170]);
      const spitfireElement = renderedItems().find(
        (element) => element.dataset.itemId === "spitfire",
      );
      if (!spitfireElement) throw new Error("The Spitfire is not rendered");
      spitfireElement.dispatchEvent(pointer("pointerdown", 230));
      spitfireElement.dispatchEvent(pointer("pointerup", 230));
      spitfireElement.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      const card = container.querySelector<HTMLElement>(".chronographia-card");

      // Below the Spitfire's box, placed in the scrolled content, and no taller than the 310 px
      // left below the box in view.
      expect(card?.style.top).toBe("120px");
      expect(card?.style.maxHeight).toBe("310px");

      // Inside what scrolls, so it keeps its place beside the Item as the Timeline scrolls.
      dragThrough([500, 200], [500, 180]);
      expect(timelineRoot().contains(card)).toBe(true);
      expect(card?.style.top).toBe("120px");
    });

    it("opens a Card above an Item low in a scrolled Timeline, in the scrolled content", async () => {
      // Five Items a month apart, whose boxes all overlap: they take five Tiers, 60 px each.
      const crowded = [1, 2, 3, 4, 5].map((month) =>
        item({
          id: `crowded-${month}`,
          milestones: { "first-flight": { date: `1936-0${month}` } },
        }),
      );
      await mountWithItems(...crowded);
      // Up 20 px: the last Item's box, 240 to 300 px down its Thread, shows 220 to 280 px down,
      // in the bottom half of the 400 px Timeline.
      dragThrough([500, 200], [500, 180]);
      const last = renderedItems().find((element) => element.dataset.itemId === "crowded-5");
      if (!last) throw new Error("The last Item is not rendered");
      last.dispatchEvent(pointer("pointerdown", 230));
      last.dispatchEvent(pointer("pointerup", 230));
      last.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      const card = container.querySelector<HTMLElement>(".chronographia-card");

      // Its bottom edge at the top of the Item's box, 240 px down the content, which is 160 px
      // above the bottom of the Timeline's unscrolled box; no taller than the 220 px in view
      // above the Item.
      expect(card?.style.bottom).toBe("160px");
      expect(card?.style.maxHeight).toBe("220px");
    });

    describe("with a vertical scrollbar narrowing the Threads and the axis", () => {
      /** The Timeline 15 px wider than its content, which stays `widthPx` across. */
      function layOutWithScrollbar() {
        scrollbarPx = 15;
      }

      function spitfireLeft(): number {
        return leftPercent(
          renderedItems().find((element) => element.dataset.itemId === "spitfire"),
        );
      }

      it("pans by the Threads' width, so time keeps up with the pointer", async () => {
        await mountWithItems(spitfire, meteor, hurricane);
        layOutWithScrollbar();
        const before = spitfireLeft();

        // A tenth of the Threads' 730.5 px.
        dragThrough([400, 100], [326.95, 100]);

        expect(spitfireLeft()).toBeCloseTo(before - 10, 2);
      });

      it("zooms around the time under the pointer on the Threads", async () => {
        await mountWithItems(spitfire, meteor, hurricane);
        layOutWithScrollbar();
        const before = spitfireLeft();

        // Over the Spitfire, 225.5 px across the Threads.
        wheel((before / 100) * widthPx, -300);

        expect(spitfireLeft()).toBeCloseTo(before, 6);
      });

      it("leaves a drag on the scrollbar to the scrollbar", async () => {
        await mountWithItems(spitfire, meteor, hurricane);
        layOutWithScrollbar();
        const root = timelineRoot();
        // The room inside the Timeline left of its scrollbar.
        Object.defineProperty(root, "clientWidth", { configurable: true, value: widthPx });
        const before = spitfireLeft();

        // Pressed on the scrollbar, in the 15 px past the content, and dragged.
        root.dispatchEvent(pointer("pointerdown", 740, { clientY: 100 }));
        root.dispatchEvent(pointer("pointermove", 700, { clientY: 150 }));
        root.dispatchEvent(pointer("pointerup", 700, { clientY: 150 }));

        expect(spitfireLeft()).toBe(before);
        expect(root.scrollTop).toBe(0);
      });
    });
  });
});

describe("Spans", () => {
  const milestoneKinds = ["first-flight", "service-entry", "retired"];
  const servicePeriod = { start: "service-entry", end: "retired" };
  const development = { start: "first-flight", end: "service-entry" };

  /** In service from 1938-08-04 to 1947-01-01, 3137 and 6209 days after the default range starts. */
  const spitfireInService = item({
    id: "spitfire",
    milestones: {
      "first-flight": { date: "1936-03-05" },
      "service-entry": { date: "1938-08-04" },
      retired: { date: "1947-01-01" },
    },
  });

  function renderedBars(): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>(".chronographia-span")];
  }

  function rightPercent(element: HTMLElement | undefined): number {
    if (!element) throw new Error("Expected an element");
    const match = /^(-?[\d.]+)%$/.exec(element.style.right);
    if (!match?.[1]) throw new Error(`Unexpected right "${element.style.right}"`);
    return Number(match[1]);
  }

  async function mountWithItems(items: Item[], spans: TimelineOptions["spans"] = [servicePeriod]) {
    const fake = scriptedDataSource();
    mount(fake.dataSource, { milestoneKinds, spans });
    fake.lastRequest().respond({ items });
    await settle();
    return fake;
  }

  it("draws a bar for an Item with both Milestones of a Span, from the first date to the second", async () => {
    await mountWithItems([spitfireInService]);

    const bars = renderedBars();
    expect(bars).toHaveLength(1);
    expect(bars[0]?.dataset.itemId).toBe("spitfire");
    expect(leftPercent(bars[0])).toBeCloseTo((3137 / 7305) * 100, 6);
    // It ends 7305 - 6209 = 1096 days before the end of the range.
    expect(rightPercent(bars[0])).toBeCloseTo((1096 / 7305) * 100, 6);
    // Alongside its Item, which stays where its Placement Milestone puts it.
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(spitfireLeft, 6);
  });

  it("draws no bar for an Item missing either Milestone of the Span", async () => {
    await mountWithItems([
      item({
        id: "hurricane",
        milestones: {
          "first-flight": { date: "1935-11-06" },
          "service-entry": { date: "1937-12-01" },
        },
      }),
      item({
        id: "seafire",
        milestones: { "first-flight": { date: "1942-01-01" }, retired: { date: "1949-01-01" } },
      }),
      item({ id: "meteor", milestones: { "first-flight": { date: "1943-03-05" } } }),
    ]);

    expect(renderedItems()).toHaveLength(3);
    expect(renderedBars()).toEqual([]);
  });

  it("draws no bar for a Span that would end before it starts", async () => {
    await mountWithItems([
      item({
        id: "hurricane",
        milestones: {
          "first-flight": { date: "1935-11-06" },
          "service-entry": { date: "1937-12-01" },
          retired: { date: "1937-01-01" },
        },
      }),
    ]);

    expect(renderedItems()).toHaveLength(1);
    expect(renderedBars()).toEqual([]);
  });

  it("draws no bars when no Span is configured", async () => {
    await mountWithItems([spitfireInService], []);

    expect(renderedItems()).toHaveLength(1);
    expect(renderedBars()).toEqual([]);
  });

  it("draws a bar for each configured Span the Item has both Milestones of", async () => {
    await mountWithItems([spitfireInService], [development, servicePeriod]);

    const bars = renderedBars();
    expect(bars.map((bar) => [bar.dataset.spanStart, bar.dataset.spanEnd])).toEqual([
      ["first-flight", "service-entry"],
      ["service-entry", "retired"],
    ]);
    // From the first flight to service entry, 2255 to 3137 days after the range starts.
    expect(leftPercent(bars[0])).toBeCloseTo(spitfireLeft, 6);
    expect(rightPercent(bars[0])).toBeCloseTo(((7305 - 3137) / 7305) * 100, 6);
  });

  it("moves the bar with its Item as the Timeline pans and zooms", async () => {
    // At 730.5 px across the default 7305-day range, one pixel is 10 days.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 730.5, 400),
    );
    try {
      await mountWithItems([spitfireInService]);
      const thread = container.querySelector<HTMLElement>(".chronographia-thread");
      if (!thread) throw new Error("No Thread rendered");

      // Dragging left by 36.5 px pans by 365 days, to 1931-01-01 to 1951-01-01.
      thread.dispatchEvent(pointer("pointerdown", 400));
      thread.dispatchEvent(pointer("pointermove", 363.5));
      thread.dispatchEvent(pointer("pointerup", 363.5));

      const [bar] = renderedBars();
      expect(leftPercent(bar)).toBeCloseTo(((3137 - 365) / 7305) * 100, 6);
      expect(rightPercent(bar)).toBeCloseTo(((1096 + 365) / 7305) * 100, 6);

      // Zooming in around the bar's start keeps it in place, and stretches its end away.
      const startPx = ((3137 - 365) / 7305) * 730.5;
      thread.dispatchEvent(wheelEvent(startPx, { deltaY: -100 }));

      expect(leftPercent(bar)).toBeCloseTo(((3137 - 365) / 7305) * 100, 6);
      expect(rightPercent(bar)).toBeLessThan(((1096 + 365) / 7305) * 100);
      // The end stays as far after the start as the Item's dates say: 3072 days, at the
      // zoomed scale.
      const durationDays = 7305 / 1.25;
      expect(100 - leftPercent(bar) - rightPercent(bar)).toBeCloseTo(
        (3072 / durationDays) * 100,
        6,
      );
    } finally {
      vi.restoreAllMocks();
    }
  });

  describe("drawn behind the Items", () => {
    // As in "Stacking Items": 730.5 px across the default 7305-day range, one pixel to 10 days,
    // with each Item's box 96 px wide, covering 960 days, and 60 px tall. The host's CSS makes
    // each bar 8 px tall.
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.classList.contains("chronographia-item")) return new DOMRect(0, 0, 96, 60);
        if (this.classList.contains("chronographia-span")) return new DOMRect(0, 0, 0, 8);
        return new DOMRect(0, 0, 730.5, 400);
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    /** First flown 1943-03-05, 4811 days in: clear of the Spitfire's box, though not of its bar. */
    const meteor = item({ id: "meteor", milestones: { "first-flight": { date: "1943-03-05" } } });
    /** First flown 1935-11-06, 120 days before the Spitfire: their boxes overlap. */
    const hurricane = item({
      id: "hurricane",
      milestones: { "first-flight": { date: "1935-11-06" } },
    });

    function tops(): Record<string, string> {
      return Object.fromEntries(
        renderedItems().map((element) => [element.dataset.itemId, element.style.top]),
      );
    }

    function threadHeight(): string | undefined {
      return container.querySelector<HTMLElement>(".chronographia-thread")?.style.height;
    }

    /** Whether every bar comes before every Item in the document, so each Item is drawn over them. */
    function barsBeforeItems(): boolean {
      const items = renderedItems();
      return renderedBars().every((bar) =>
        items.every(
          (element) =>
            (bar.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        ),
      );
    }

    it("stacks an Item beside another whose bar its box overlaps, as if there were no bars", async () => {
      await mountWithItems([spitfireInService, meteor]);

      expect(tops()).toEqual({ spitfire: "0px", meteor: "0px" });
      // The Tier is as tall as the Items' boxes alone.
      expect(threadHeight()).toBe("60px");
    });

    it("stacks an Item beside another whose bar starts before that Item's box", async () => {
      // The Gladiator's box covers 1247 to 2207 days in, clear of the Spitfire's box from 2255,
      // though the Spitfire's bar reaches back to its development start, 1096 days in.
      const spitfireInDevelopment = item({
        id: "spitfire",
        milestones: {
          "development-start": { date: "1933-01-01" },
          "first-flight": { date: "1936-03-05" },
        },
      });
      const gladiator = item({
        id: "gladiator",
        milestones: { "first-flight": { date: "1933-06-01" } },
      });
      const fake = scriptedDataSource();
      mount(fake.dataSource, {
        milestoneKinds: ["first-flight", "development-start"],
        spans: [{ start: "development-start", end: "first-flight" }],
      });
      fake.lastRequest().respond({ items: [spitfireInDevelopment, gladiator] });
      await settle();

      expect(tops()).toEqual({ spitfire: "0px", gladiator: "0px" });
    });

    it("draws the bar along the bottom of its Item's box, in the Item's Tier", async () => {
      await mountWithItems([spitfireInService, meteor, hurricane]);

      // The Hurricane's box overlaps the Spitfire's, which goes in the second Tier. The Meteor
      // clears the Hurricane, so it shares the first.
      expect(tops()).toEqual({ spitfire: "60px", meteor: "0px", hurricane: "0px" });
      // The bar's bottom meets the bottom of the Spitfire's box, at 120 px.
      expect(renderedBars()[0]?.style.top).toBe("112px");
      expect(threadHeight()).toBe("120px");
    });

    it("draws an Item's several bars one below another, the last along the bottom of its box", async () => {
      await mountWithItems([spitfireInService], [development, servicePeriod]);

      expect(renderedBars().map((bar) => bar.style.top)).toEqual(["44px", "52px"]);
      expect(threadHeight()).toBe("60px");
    });

    it("draws every bar behind every Item", async () => {
      // The Spitfire comes after the others, so its bar must still go before them.
      await mountWithItems([meteor, hurricane, spitfireInService]);

      expect(renderedBars()).toHaveLength(1);
      expect(barsBeforeItems()).toBe(true);
    });

    it("draws the bars of Items loaded later behind the Items already drawn", async () => {
      const fake = await mountWithItems([meteor]);
      const thread = container.querySelector<HTMLElement>(".chronographia-thread");
      if (!thread) throw new Error("No Thread rendered");

      // Dragging right across the whole width pans 7305 days earlier, bringing a new window in.
      thread.dispatchEvent(pointer("pointerdown", 0));
      thread.dispatchEvent(pointer("pointermove", 365));
      thread.dispatchEvent(pointer("pointermove", 730.5));
      thread.dispatchEvent(pointer("pointerup", 730.5));
      for (const pending of fake.requests.slice(1)) pending.respond({ items: [spitfireInService] });
      await settle();

      expect(renderedItems().map((element) => element.dataset.itemId)).toEqual([
        "meteor",
        "spitfire",
      ]);
      expect(renderedBars()).toHaveLength(1);
      expect(barsBeforeItems()).toBe(true);
    });

    it("opens the Card of an Item drawn over another's bar when it is clicked", async () => {
      await mountWithItems([spitfireInService, meteor]);
      const meteorElement = renderedItems().find((element) => element.dataset.itemId === "meteor");
      if (!meteorElement) throw new Error("No Meteor rendered");

      meteorElement.dispatchEvent(pointer("pointerdown", 500));
      meteorElement.dispatchEvent(pointer("pointerup", 500));
      meteorElement.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 500 }),
      );

      const cards = [...container.querySelectorAll<HTMLElement>(".chronographia-card")];
      expect(cards.map((card) => card.dataset.itemId)).toEqual(["meteor"]);
    });
  });

  it("opens the Item's Card when its bar is clicked", async () => {
    await mountWithItems([spitfireInService]);
    const [bar] = renderedBars();
    if (!bar) throw new Error("No bar rendered");

    bar.dispatchEvent(pointer("pointerdown", 100));
    bar.dispatchEvent(pointer("pointerup", 100));
    bar.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: 100 }));

    const cards = [...container.querySelectorAll<HTMLElement>(".chronographia-card")];
    expect(cards.map((card) => card.dataset.itemId)).toEqual(["spitfire"]);
  });

  it("leaves the bar's look to the host's CSS", async () => {
    const style = document.createElement("style");
    style.textContent = `
      .chronographia-span { background-color: rgb(1, 2, 3); height: 4px; }
      .chronographia-span[data-span-start="service-entry"] { border-top-color: rgb(4, 5, 6); }
    `;
    document.head.append(style);
    try {
      await mountWithItems([spitfireInService]);
      const [bar] = renderedBars();
      if (!bar) throw new Error("No bar rendered");

      expect(getComputedStyle(bar).backgroundColor).toBe("rgb(1, 2, 3)");
      expect(getComputedStyle(bar).height).toBe("4px");
      expect(getComputedStyle(bar).borderTopColor).toBe("rgb(4, 5, 6)");
      // The library sets only where the bar is, never how it looks.
      const inlineProperties = Array.from({ length: bar.style.length }, (_, i) =>
        bar.style.item(i),
      );
      expect(["left", "position", "right", "top"]).toEqual(
        expect.arrayContaining(inlineProperties),
      );
    } finally {
      style.remove();
    }
  });
});

describe("Time bounds", () => {
  // As for panning, the Timeline is laid out at 730.5 px, so one pixel is 10 days at first.
  const widthPx = 730.5;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 1930-01-01 to 1960-01-01, 10957 days: the default visible range starts at its start, and
  // 1940-01-01 to 1960-01-01, at its end, lasts the same 7305 days (1940 is 3652 days after 1930).
  const timeBounds = {
    start: new Date("1930-01-01T00:00:00Z"),
    end: new Date("1960-01-01T00:00:00Z"),
  };

  // The supported time range: the whole calendar years JS Date can hold.
  const earliestSupported = new Date("-271820-01-01T00:00:00Z");
  const latestSupported = new Date("+275760-01-01T00:00:00Z");

  async function mountWithSpitfire(options: Parameters<typeof mount>[1] = {}) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx, 400),
    );
    const fake = scriptedDataSource();
    mount(fake.dataSource, { timeBounds, ...options });
    fake.lastRequest().respond({ items: [spitfire] });
    await settle();
    return fake;
  }

  /** Drags across the Thread from one horizontal position to others, then lets go. */
  function drag(...clientXs: number[]) {
    const [from, ...to] = clientXs;
    if (from === undefined) throw new Error("drag needs a starting position");
    const thread = container.querySelector(".chronographia-thread");
    if (!thread) throw new Error("No Thread rendered");
    thread.dispatchEvent(pointer("pointerdown", from));
    for (const x of to) thread.dispatchEvent(pointer("pointermove", x));
    thread.dispatchEvent(pointer("pointerup", to.at(-1) ?? from));
  }

  /** Turns the wheel over the Thread, as in "Zooming with the wheel": a positive deltaY zooms out. */
  function wheel(clientX: number, deltaY: number) {
    container
      .querySelector(".chronographia-thread")
      ?.dispatchEvent(wheelEvent(clientX, { deltaY }));
  }

  it("rejects time bounds with an invalid date, or that do not start before they end", () => {
    expect(() =>
      mount(scriptedDataSource().dataSource, {
        timeBounds: { start: new Date("not a date"), end: timeBounds.end },
      }),
    ).toThrow(/timeBounds.*valid dates/);
    expect(() =>
      mount(scriptedDataSource().dataSource, {
        timeBounds: { start: timeBounds.start, end: timeBounds.start },
      }),
    ).toThrow(/timeBounds.*start.*before.*end/);
  });

  it("rejects time bounds beyond the supported time range", () => {
    // JS Date's own limits, a little beyond the whole years the Timeline supports.
    for (const bounds of [
      { start: new Date(-8.64e15), end: timeBounds.end },
      { start: timeBounds.start, end: new Date(8.64e15) },
    ]) {
      expect(() => mount(scriptedDataSource().dataSource, { timeBounds: bounds })).toThrow(
        /timeBounds.*supported time range/,
      );
    }
  });

  it("rejects time bounds shorter than the minimum zoom duration", () => {
    const short = { start: timeBounds.start, end: new Date(timeBounds.start.getTime() + day) };
    expect(() =>
      mount(scriptedDataSource().dataSource, {
        timeBounds: short,
        zoomBounds: { minDurationMs: 2 * day, maxDurationMs: 10 * day },
      }),
    ).toThrow(/timeBounds.*minDurationMs/);
  });

  it("accepts time bounds that are the whole supported time range", () => {
    const supported = { start: earliestSupported, end: latestSupported };
    expect(() => mount(scriptedDataSource().dataSource, { timeBounds: supported })).not.toThrow();
  });

  it("rejects a visible range that does not lie within the time bounds", () => {
    for (const visibleRange of [
      { start: new Date("1929-12-31T00:00:00Z"), end: new Date("1950-01-01T00:00:00Z") },
      { start: new Date("1940-01-01T00:00:00Z"), end: new Date("1960-01-02T00:00:00Z") },
    ]) {
      expect(() => mount(scriptedDataSource().dataSource, { timeBounds, visibleRange })).toThrow(
        /visibleRange.*timeBounds/,
      );
    }
  });

  it("rejects a visible range beyond the supported time range when no time bounds are set", () => {
    const visibleRange = { start: new Date(-8.64e15), end: new Date("-100000-01-01T00:00:00Z") };
    expect(() =>
      mount(scriptedDataSource().dataSource, {
        visibleRange,
        zoomBounds: { minDurationMs: day, maxDurationMs: 2 * 8.64e15 },
      }),
    ).toThrow(/visibleRange.*supported time range/);
  });

  it("accepts a visible range that fills the time bounds", () => {
    expect(() =>
      mount(scriptedDataSource().dataSource, { timeBounds, visibleRange: timeBounds }),
    ).not.toThrow();
  });

  it("stops panning at the start of the time bounds", async () => {
    await mountWithSpitfire();

    // Dragging right would reveal 1929, before the bounds start.
    drag(100, 136.5);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 7305) * 100, 6);
  });

  it("lands exactly on the start of the time bounds when a drag from inside pushes past it", async () => {
    // 1931-01-01 to 1951-01-01 lasts 7305 days and starts 365 days into the bounds.
    await mountWithSpitfire({
      visibleRange: {
        start: new Date("1931-01-01T00:00:00Z"),
        end: new Date("1951-01-01T00:00:00Z"),
      },
    });

    // Dragging right by 100 px would pan 1000 days earlier, 635 days before the bounds start;
    // the range starts at 1930 instead, where the Spitfire is 2255 days in.
    drag(100, 150, 200);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 7305) * 100, 6);
  });

  it("lands exactly on the end of the time bounds when a drag from inside pushes past it", async () => {
    // 1934-01-01 to 1959-01-01 lasts 9131 days, so one pixel is 12.5 days.
    await mountWithSpitfire({
      visibleRange: {
        start: new Date("1934-01-01T00:00:00Z"),
        end: new Date("1959-01-01T00:00:00Z"),
      },
    });

    // Dragging left by 100 px would pan 1250 days later, past the bounds' 1960 end; the range
    // ends at 1960 instead, so it starts 10957 - 9131 = 1826 days after 1930 (1935-01-01).
    drag(400, 350, 300);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(((2255 - 1826) / 9131) * 100, 6);
  });

  it("shifts the visible range to stay within the time bounds when zooming out near the start", async () => {
    await mountWithSpitfire();

    // Zooming out by 1.25 around the middle would start the range before 1930; it starts at
    // 1930 instead, lasting 9131.25 days.
    wheel(widthPx / 2, 100);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 9131.25) * 100, 6);
  });

  it("shifts the visible range to end at the time bounds when zooming out near the end", async () => {
    await mountWithSpitfire({
      visibleRange: { start: new Date("1940-01-01T00:00:00Z"), end: timeBounds.end },
    });

    // Zooming out by 1.25 around the middle would end the range after 1960; it ends at 1960
    // instead, lasting 9131.25 days, so it starts 10957 - 9131.25 = 1825.75 days after 1930.
    wheel(widthPx / 2, 100);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo(((2255 - 1825.75) / 9131.25) * 100, 6);
  });

  it("stops zooming out once the visible range fills the time bounds", async () => {
    // The default zoom bounds allow 1000 years, far more than the bounds' 10957 days.
    await mountWithSpitfire();

    wheel(widthPx / 2, 10_000);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 10957) * 100, 6);

    wheel(100, 100);

    expect(leftPercent(renderedItems()[0])).toBeCloseTo((2255 / 10957) * 100, 6);
  });

  it("neither pans nor zooms out when mounted with a visible range that fills the time bounds", async () => {
    await mountWithSpitfire({ visibleRange: timeBounds });
    const filled = (2255 / 10957) * 100;

    drag(100, 200);
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(filled, 6);

    drag(300, 200);
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(filled, 6);

    wheel(100, 100);
    expect(leftPercent(renderedItems()[0])).toBeCloseTo(filled, 6);
  });
});
