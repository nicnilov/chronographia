import type { VisibleRange, ZoomBounds } from "./visible-range.ts";

/**
 * The layout box of the element time is laid out across, or undefined while it has no width to
 * map time across.
 */
function measure(timeArea: HTMLElement): DOMRect | undefined {
  const box = timeArea.getBoundingClientRect();
  return box.width > 0 ? box : undefined;
}

/**
 * Lets the viewer pan by dragging across `root` with the main button: the time under the
 * pointer stays under it, even when the wheel zooms mid-drag. The pointer is measured against
 * `timeline.timeArea`, the element the visible range spans, which a vertical scrollbar can make
 * narrower than `root`. Each move reports the visible range's new start, which the Timeline may
 * pin at the edge of its time bounds; the time under the pointer then stops following it.
 */
export function panByDragging(
  root: HTMLElement,
  timeline: {
    readonly timeArea: HTMLElement;
    visibleRange(): VisibleRange;
    panTo(startMs: number): void;
  },
): void {
  let drag:
    | {
        readonly pointerId: number;
        /** Where the pointer was at the last move, or at pointerdown before any move. */
        lastClientX: number;
        readonly widthPx: number;
      }
    | undefined;
  root.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    // Measured once per drag, so the drag keeps its scale and a move does not force a layout.
    const box = measure(timeline.timeArea);
    if (!box) return;
    drag = { pointerId: event.pointerId, lastClientX: event.clientX, widthPx: box.width };
    // Keeps the drag going when the pointer leaves the Timeline, and stops text selection.
    root.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  root.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    // Each move pans from the range as it is now, so a zoom since the last move is kept.
    const { startMs, durationMs } = timeline.visibleRange();
    const movedPx = event.clientX - drag.lastClientX;
    drag.lastClientX = event.clientX;
    // Known precision limit: at the finest zoom, millennia from 1970, one pixel of drag can be
    // less than the precision a timestamp that far from 1970 can hold, so a slow drag loses its
    // small moves and pans in lags, while a quicker one pans as expected. Millisecond precision
    // that far away has no realistic historical use; a host's time bounds keep it out of sight.
    timeline.panTo(startMs - (movedPx * durationMs) / drag.widthPx);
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
 * Lets the viewer scroll `root` vertically by dragging with the main button: the content follows
 * the pointer up and down. With `panByDragging` on the same element, one drag does both, the
 * horizontal part panning time and the vertical part scrolling.
 */
export function scrollByDragging(root: HTMLElement): void {
  let drag: { readonly pointerId: number; lastClientY: number } | undefined;
  root.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    drag = { pointerId: event.pointerId, lastClientY: event.clientY };
  });
  root.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId) return;
    // The browser keeps scrollTop within what the content allows.
    root.scrollTop -= event.clientY - drag.lastClientY;
    drag.lastClientY = event.clientY;
  });
  function endDrag(event: PointerEvent): void {
    if (event.pointerId === drag?.pointerId) drag = undefined;
  }
  root.addEventListener("pointerup", endDrag);
  root.addEventListener("pointercancel", endDrag);
  root.addEventListener("lostpointercapture", endDrag);
}

/**
 * Lets the viewer zoom with the mouse wheel or a trackpad over `root`: the time under the
 * pointer stays under it, measured against `timeline.timeArea` as for `panByDragging`. Turning
 * the wheel away from the viewer (a negative deltaY) zooms in. Zooming stops at the bounds'
 * durations. Each turn reports the new visible range.
 */
export function zoomByWheel(
  root: HTMLElement,
  zoomBounds: ZoomBounds,
  timeline: {
    readonly timeArea: HTMLElement;
    visibleRange(): VisibleRange;
    zoomTo(range: VisibleRange): void;
  },
): void {
  const { minDurationMs, maxDurationMs } = zoomBounds;
  root.addEventListener(
    "wheel",
    (event) => {
      // A sideways scroll does not zoom, so the page keeps it.
      if (event.deltaY === 0) return;
      // Measured on every turn: unlike a drag, a wheel gesture has no start to measure at.
      const box = measure(timeline.timeArea);
      if (!box) return;
      // The page would otherwise scroll as well, even when zooming has stopped at a bound.
      event.preventDefault();
      const { startMs, durationMs } = timeline.visibleRange();
      const pointerFraction = (event.clientX - box.left) / box.width;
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

/** How far, in pixels, the pointer can move between press and release for a click to count. */
const clickTolerancePx = 4;

/**
 * Reports each click on `root` that is not the end of a drag, with the node the pointer was
 * pressed on. A browser may fire the click at `root` itself when a drag has captured the
 * pointer, so the pressed node, not the click's target, says what was clicked.
 */
export function clickWithoutDragging(
  root: HTMLElement,
  onClick: (pressedNode: Node, event: MouseEvent) => void,
): void {
  let press:
    | {
        readonly pointerId: number;
        readonly node: Node;
        readonly clientX: number;
        readonly clientY: number;
        dragged: boolean;
      }
    | undefined;
  root.addEventListener("pointerdown", (event) => {
    press =
      event.isPrimary && event.button === 0 && event.target instanceof Node
        ? {
            pointerId: event.pointerId,
            node: event.target,
            clientX: event.clientX,
            clientY: event.clientY,
            dragged: false,
          }
        : undefined;
  });
  function track(event: PointerEvent): void {
    if (event.pointerId !== press?.pointerId) return;
    const movedPx = Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY);
    if (movedPx > clickTolerancePx) press.dragged = true;
  }
  root.addEventListener("pointermove", track);
  root.addEventListener("pointerup", track);
  root.addEventListener("pointercancel", () => {
    press = undefined;
  });
  root.addEventListener("click", (event) => {
    const pressed = press;
    press = undefined;
    if (pressed?.dragged) return;
    const node = pressed?.node ?? event.target;
    if (node instanceof Node) onClick(node, event);
  });
}
