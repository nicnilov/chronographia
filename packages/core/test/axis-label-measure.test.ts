import { afterEach, describe, expect, it, vi } from "vitest";
import { createTimeline, type DataSource, type ThreadWindow } from "@chronographia/core";

/** A Data Source whose request never answers; the axis still draws its ticks. */
const dataSource: DataSource<"first-flight", unknown> = {
  loadThread() {
    return new Promise<ThreadWindow<"first-flight", unknown>>(() => {});
  },
};

describe("Timeline axis label width", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  function mount(widthPx: number) {
    const container = document.createElement("div");
    container.style.fontSize = "10px";
    document.body.append(container);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, widthPx, 400),
    );
    createTimeline({
      container,
      dataSource,
      milestoneKinds: ["first-flight"],
      visibleRange: {
        start: new Date("1930-01-01T00:00:00Z"),
        end: new Date("1950-01-01T00:00:00Z"),
      },
      zoomBounds: { minDurationMs: 60 * 60 * 1000, maxDurationMs: 365_250 * 24 * 60 * 60 * 1000 },
    });
    return container;
  }

  function minorLabels(container: HTMLElement): (string | null)[] {
    return [...container.querySelectorAll<HTMLElement>(".chronographia-axis-tick-minor")].map(
      (tick) => tick.textContent,
    );
  }

  it("measures labels with the computed font through canvas and caches the widths", () => {
    // Wider than the 0.6 em estimate: 10 px per character at 10 px type (the estimate is 6 px).
    const measureText = vi.fn((text: string) => ({ width: text.length * 10 }) as TextMetrics);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText,
    } as unknown as CanvasRenderingContext2D);

    const first = mount(730.5);
    const firstLabels = minorLabels(first);
    // A 4-character year is 40 px wide plus the 10 px gap, more than the 36.5 px per year, so
    // the axis must choose a coarser step than one tick per year.
    expect(firstLabels.length).toBeGreaterThan(0);
    expect(firstLabels.length).toBeLessThan(20);
    expect(measureText).toHaveBeenCalled();
    const callsAfterFirst = measureText.mock.calls.length;

    // A second Timeline in the same font reuses the cached widths for the same label shapes.
    const second = mount(730.5);
    expect(minorLabels(second)).toEqual(firstLabels);
    expect(measureText.mock.calls.length).toBe(callsAfterFirst);
  });
});
