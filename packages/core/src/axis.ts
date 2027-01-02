import type { TimeModel } from "./time-model.ts";
import { percentAt, percentOf, type VisibleRange } from "./visible-range.ts";

/**
 * The Timeline's time axis. It sets only the positioning it needs: the axis is
 * `position: sticky` at the top, above the Items, so it stays in view while the Threads scroll
 * beneath it, and each tick is `position: absolute` with its `left` set. It ships no
 * stylesheet, so the host page must place the two rows, or major and minor labels overlap:
 *
 * - `.chronographia-axis`: the axis; give it a height that holds both rows, and a background,
 *   or Items scrolled beneath it show through.
 * - `.chronographia-axis-row-minor`, `.chronographia-axis-row-major`: the two rows.
 * - `.chronographia-axis-tick` with `.chronographia-axis-tick-minor` or
 *   `.chronographia-axis-tick-major`: a tick; give minor ticks `bottom` and major ticks `top`
 *   (or the reverse), and `white-space: nowrap`.
 * - `.chronographia-axis-label`: the label inside a tick.
 *
 * See the README's "Styling the axis" for an example.
 */
export interface Axis {
  readonly element: HTMLElement;
  /**
   * Draws the Time Model's ticks across the visible range, at the finest step whose labels
   * fit the axis's width. Draws none while the axis has no width.
   */
  render(range: VisibleRange): void;
}

/**
 * How wide a label's characters are taken to be, in em, when no 2D canvas context is
 * available to measure the real text. Labels are mostly digits, which are about 0.5 to 0.6 em
 * wide in common fonts. Measuring with canvas `measureText` and the computed font avoids
 * creating DOM text for each candidate step, and widths are cached per font and label.
 */
const characterWidthEm = 0.6;
/** The least space between one label's end and the next label's start, in em. */
const labelGapEm = 1;
/** The font size to assume when the axis's computed one cannot be read, in pixels. */
const defaultFontSizePx = 16;

/** One canvas per page, reused with each font the axis is rendered in. */
let sharedCanvasContext: CanvasRenderingContext2D | null | undefined;
let sharedCanvasFont = "";
/** Measured widths, keyed by font, letter-spacing and text transform, then by label. */
const labelWidthCache = new Map<string, Map<string, number>>();

function canvasContext(): CanvasRenderingContext2D | null {
  if (sharedCanvasContext === undefined) {
    try {
      sharedCanvasContext = document.createElement("canvas").getContext("2d");
    } catch {
      sharedCanvasContext = null;
    }
  }
  return sharedCanvasContext;
}

/** Applies the CSS `text-transform` the host page gives the labels before measuring. */
function transformLabel(label: string, transform: string): string {
  switch (transform) {
    case "uppercase":
      return label.toUpperCase();
    case "lowercase":
      return label.toLowerCase();
    case "capitalize":
      return label.replace(
        /(^|\s)(\p{L})/gu,
        (_, space: string, letter: string) => space + letter.toUpperCase(),
      );
    default:
      return label;
  }
}

/**
 * Returns a function that measures a label's rendered width in pixels for the element's
 * computed font, letter-spacing and text-transform. Widths are cached per font and label, so
 * trying several candidate steps costs no DOM work. Falls back to the em estimate when the
 * canvas cannot measure text.
 */
function createLabelMeasurer(element: HTMLElement, fontSizePx: number): (label: string) => number {
  const style = getComputedStyle(element);
  const fontFamily = style.fontFamily || "sans-serif";
  const fontStyle = style.fontStyle || "normal";
  const fontVariant = style.fontVariant || "normal";
  const fontWeight = style.fontWeight || "400";
  const parsedLetterSpacing = Number.parseFloat(style.letterSpacing);
  const letterSpacingPx = Number.isFinite(parsedLetterSpacing) ? parsedLetterSpacing : 0;
  const textTransform = style.textTransform || "none";
  const font = `${fontStyle} ${fontVariant} ${fontWeight} ${fontSizePx}px ${fontFamily}`;
  const estimatedCharacterPx = characterWidthEm * fontSizePx;
  const cacheKey = `${font}|${letterSpacingPx}|${textTransform}`;
  const context = canvasContext();
  return (label) => {
    let widths = labelWidthCache.get(cacheKey);
    if (!widths) {
      widths = new Map();
      labelWidthCache.set(cacheKey, widths);
    }
    const cached = widths.get(label);
    if (cached !== undefined) return cached;
    const text = transformLabel(label, textTransform);
    let widthPx = Number.NaN;
    if (context) {
      if (sharedCanvasFont !== font) {
        context.font = font;
        sharedCanvasFont = font;
      }
      widthPx = context.measureText(text)?.width ?? Number.NaN;
    }
    if (!Number.isFinite(widthPx) || widthPx <= 0) widthPx = text.length * estimatedCharacterPx;
    // Canvas ignores CSS letter-spacing, which adds space after each character.
    widthPx += letterSpacingPx * text.length;
    if (widths.size >= 4096) widths.clear();
    widths.set(label, widthPx);
    return widthPx;
  };
}

/** A tick to draw: its label, and where it sits across the axis as a CSS length. */
interface DrawnTick {
  readonly label: string;
  readonly left: string;
}

/**
 * One row of ticks, minor or major. Its tick elements are kept and reused from one render to
 * the next, so panning and zooming only move and relabel them.
 */
function createTickRow(kind: "minor" | "major") {
  const element = document.createElement("div");
  element.className = `chronographia-axis-row chronographia-axis-row-${kind}`;
  const ticks: { readonly element: HTMLElement; readonly label: HTMLElement }[] = [];
  let shown = 0;

  function createTick() {
    const tick = document.createElement("div");
    tick.className = `chronographia-axis-tick chronographia-axis-tick-${kind}`;
    tick.style.position = "absolute";
    const label = document.createElement("span");
    label.className = "chronographia-axis-label";
    tick.append(label);
    return { element: tick, label };
  }

  return {
    element,
    show(drawn: readonly DrawnTick[]) {
      drawn.forEach(({ label, left }, index) => {
        let tick = ticks[index];
        if (!tick) {
          tick = createTick();
          ticks.push(tick);
        }
        // Only what changed is written, so an unchanged tick costs the browser nothing.
        if (tick.element.style.left !== left) tick.element.style.left = left;
        if (tick.label.textContent !== label) tick.label.textContent = label;
        if (index >= shown) element.append(tick.element);
      });
      for (const tick of ticks.slice(drawn.length, shown)) tick.element.remove();
      shown = drawn.length;
    },
  };
}

export function createAxis(timeModel: TimeModel): Axis {
  const element = document.createElement("div");
  element.className = "chronographia-axis";
  // Sticky, like relative, holds the absolutely placed ticks.
  element.style.position = "sticky";
  element.style.top = "0";
  element.style.zIndex = "1";
  const minorRow = createTickRow("minor");
  const majorRow = createTickRow("major");
  element.append(minorRow.element, majorRow.element);

  return {
    element,
    render(range) {
      const widthPx = element.getBoundingClientRect().width;
      if (!(widthPx > 0)) {
        minorRow.show([]);
        majorRow.show([]);
        return;
      }
      const fontSizePx = Number.parseFloat(getComputedStyle(element).fontSize) || defaultFontSizePx;
      const gapPx = labelGapEm * fontSizePx;
      const pxPerMs = widthPx / range.durationMs;
      const labelWidthPx = createLabelMeasurer(element, fontSizePx);

      const { startMs, durationMs } = range;
      const { minor, major } = timeModel.ticksWithin(
        startMs,
        startMs + durationMs,
        (spacingMs, longestLabelChars, labelSample) =>
          spacingMs * pxPerMs >= labelWidthPx(labelSample ?? "0".repeat(longestLabelChars)) + gapPx,
      );

      minorRow.show(minor.map(({ timeMs, label }) => ({ label, left: percentAt(range, timeMs) })));

      const majorLefts = major.map(({ timeMs }) => (timeMs - startMs) * pxPerMs);
      majorRow.show(
        major.map(({ label }, index) => {
          let leftPx = majorLefts[index] ?? 0;
          // The first major label names the unit the range starts in. When that unit starts
          // before the range, the label stays at the left edge, so the viewer can still tell
          // which year or month is in view, until the next label pushes it out.
          if (index === 0 && leftPx < 0) {
            const nextLeftPx = majorLefts[1] ?? Number.POSITIVE_INFINITY;
            leftPx = Math.max(leftPx, Math.min(0, nextLeftPx - labelWidthPx(label) - gapPx));
          }
          return { label, left: percentOf(leftPx / widthPx) };
        }),
      );
    },
  };
}
