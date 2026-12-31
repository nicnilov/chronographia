import type { VisibleRange, ZoomBounds } from "./visible-range.js";

/**
 * Lets the viewer pan by dragging across `root` with the main button: the time under the
 * pointer when the drag starts stays under it. Each move reports the visible range's new start.
 */
export function panByDragging(
  root: HTMLElement,
  timeline: { visibleRange(): VisibleRange; panTo(startMs: number): void },
): void {
  let drag:
    | {
        readonly pointerId: number;
        readonly clientX: number;
        readonly rangeAtPointerDown: VisibleRange;
        readonly widthPx: number;
      }
    | undefined;
  root.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    // Measured once per drag, so a move does not force a layout.
    const widthPx = root.getBoundingClientRect().width;
    if (widthPx <= 0) return;
    drag = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      rangeAtPointerDown: timeline.visibleRange(),
      widthPx,
    };
    // Keeps the drag going when the pointer leaves the Timeline, and stops text selection.
    root.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  root.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    const { startMs, durationMs } = drag.rangeAtPointerDown;
    timeline.panTo(startMs - ((event.clientX - drag.clientX) * durationMs) / drag.widthPx);
  });
  function endDrag(event: PointerEvent): void {
    if (event.pointerId === drag?.pointerId) drag = undefined;
  }
  root.addEventListener("pointerup", endDrag);
  root.addEventListener("pointercancel", endDrag);
  root.addEventListener("lostpointercapture", endDrag);
  // An Item's image would otherwise start the browser's own drag and drop.
  root.addEventListener("dragstart", (event) => event.preventDefault());
}

/**
 * Lets the viewer zoom with the mouse wheel or a trackpad over `root`: the time under the
 * pointer stays under it. Turning the wheel away from the viewer (a negative deltaY) zooms in.
 * Zooming stops at the bounds' durations. Each turn reports the new visible range.
 */
export function zoomByWheel(
  root: HTMLElement,
  timeline: {
    visibleRange(): VisibleRange;
    readonly zoomBounds: ZoomBounds;
    zoomTo(range: VisibleRange): void;
  },
): void {
  const { minDurationMs, maxDurationMs } = timeline.zoomBounds;
  root.addEventListener(
    "wheel",
    (event) => {
      const bounds = root.getBoundingClientRect();
      if (bounds.width <= 0) return;
      // The page would otherwise scroll as well.
      event.preventDefault();
      const { startMs, durationMs } = timeline.visibleRange();
      const pointerFraction = (event.clientX - bounds.left) / bounds.width;
      const pointerMs = startMs + pointerFraction * durationMs;
      const newDurationMs = Math.min(
        maxDurationMs,
        Math.max(minDurationMs, durationMs * zoomFactor(event)),
      );
      if (newDurationMs === durationMs) return;
      timeline.zoomTo({
        startMs: pointerMs - pointerFraction * newDurationMs,
        durationMs: newDurationMs,
      });
    },
    // Not passive, so preventDefault can stop the page scrolling.
    { passive: false },
  );
}

/** How many pixels a wheel line or page is taken to be, as browsers roughly scroll them. */
const pixelsPerLine = 16;
const pixelsPerPage = 800;

/** How far 100 px of wheel movement zooms: in to 1 / 1.25 of the duration, or out by 1.25. */
const zoomPer100Px = 1.25;

/** The factor a wheel event scales the visible duration by. */
function zoomFactor(event: WheelEvent): number {
  const deltaPx =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? event.deltaY * pixelsPerLine
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? event.deltaY * pixelsPerPage
        : event.deltaY;
  return zoomPer100Px ** (deltaPx / 100);
}
