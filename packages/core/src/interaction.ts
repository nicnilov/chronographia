import type { VisibleRange } from "./visible-range.js";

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
