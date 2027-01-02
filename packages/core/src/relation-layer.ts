import type { ItemBox } from "./placement.ts";
import type { Relation } from "./relation.ts";

const svgNamespace = "http://www.w3.org/2000/svg";

type Point = readonly [x: number, y: number];

/**
 * The corner points of the elbow connector between two Item boxes: across, then up or down, then
 * across. Which end is which plays no part; it depends only on where the boxes sit, so a
 * Relation's direction never changes its shape.
 *
 * It leaves the right edge of the box further left, halfway down it, and reaches the left edge of
 * the other halfway down, turning halfway between the two. When the boxes overlap across, as
 * boxes in different Tiers can, it joins their left edges instead, turning a little left of both,
 * so it never runs back through a box.
 */
function elbowPoints(a: ItemBox, b: ItemBox): Point[] {
  const [first, second] = a.leftPx <= b.leftPx ? [a, b] : [b, a];
  const firstMiddlePx = first.topPx + first.heightPx / 2;
  const secondMiddlePx = second.topPx + second.heightPx / 2;
  const firstRightPx = first.leftPx + first.widthPx;
  const apartAcross = firstRightPx <= second.leftPx;
  const startPx = apartAcross ? firstRightPx : first.leftPx;
  const turnPx = apartAcross
    ? (firstRightPx + second.leftPx) / 2
    : first.leftPx - overlappingTurnOffsetPx;
  return [
    [startPx, firstMiddlePx],
    [turnPx, firstMiddlePx],
    [turnPx, secondMiddlePx],
    [second.leftPx, secondMiddlePx],
  ];
}

/** How far left of two boxes that overlap across their connector turns, in pixels. */
const overlappingTurnOffsetPx = 8;

/**
 * The SVG path through `points`, each segment across or up and down. With a radius, each corner
 * is rounded by a quarter-turn curve of that radius, or less where a segment beside it is too
 * short: at most half of it, so neighbouring corners never cross.
 */
function pathThrough(points: readonly Point[], cornerRadiusPx: number): string {
  const [start, ...rest] = points;
  if (!start) return "";
  const commands = [`M ${start[0]} ${start[1]}`];
  for (let index = 0; index < rest.length; index++) {
    const previous = points[index] as Point;
    const corner = rest[index] as Point;
    const next = rest[index + 1];
    const radiusPx =
      next === undefined
        ? 0
        : Math.min(
            cornerRadiusPx,
            segmentLengthPx(previous, corner) / 2,
            segmentLengthPx(corner, next) / 2,
          );
    if (next === undefined || radiusPx <= 0) {
      commands.push(corner[0] === previous[0] ? `V ${corner[1]}` : `H ${corner[0]}`);
      continue;
    }
    const [inX, inY] = towards(corner, previous, radiusPx);
    const [outX, outY] = towards(corner, next, radiusPx);
    commands.push(`L ${inX} ${inY}`, `Q ${corner[0]} ${corner[1]} ${outX} ${outY}`);
  }
  return commands.join(" ");
}

function segmentLengthPx(a: Point, b: Point): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
}

/** The point `distancePx` from `from` along the straight segment towards `to`. */
function towards(from: Point, to: Point, distancePx: number): Point {
  return [
    from[0] + Math.sign(to[0] - from[0]) * distancePx,
    from[1] + Math.sign(to[1] - from[1]) * distancePx,
  ];
}

/** A Relation's identity: the Timeline holds each once, however many windows bring it. */
function relationKey({ from, to, kind }: Relation): string {
  return JSON.stringify([from, to, kind]);
}

/**
 * The single SVG layer the Timeline draws Relations in, above the Items, as elbow connectors. It
 * holds every Relation the Data Source has sent, and draws those whose two ends are both drawn.
 * Relations never affect where Items are placed (#1, Layout), and connectors may overlap.
 *
 * The layer lets pointer events through to the Items beneath it. Each connector is a
 * `path.chronographia-relation`, with a `chronographia-relation-<kind>` class for its kind
 * (left out for a kind that is not a single class name), and carries its Relation's ends and
 * kind as `data-relation-from`, `data-relation-to` and `data-relation-kind`. It ships no
 * stylesheet beyond `fill: none` and a default stroke.
 */
export interface RelationLayer {
  readonly element: SVGSVGElement;
  /** Holds these Relations, beside those already held. A Relation already held is kept once. */
  addRelations(relations: readonly Relation[]): void;
  /**
   * Draws each held Relation whose two ends are drawn, between the boxes `itemBox` gives for
   * them, which must be in the layer's coordinates, and no other.
   */
  draw(itemBox: (id: string) => ItemBox | undefined): void;
}

export function createRelationLayer(options: { readonly cornerRadiusPx: number }): RelationLayer {
  const element = document.createElementNS(svgNamespace, "svg");
  element.classList.add("chronographia-relations");
  // Over the whole band, drawing past its edges too, and never in the way of a click.
  element.style.position = "absolute";
  element.style.left = "0";
  element.style.top = "0";
  element.style.width = "100%";
  element.style.height = "100%";
  element.style.overflow = "visible";
  element.style.pointerEvents = "none";

  const relations = new Map<string, Relation>();
  /** The drawn connector of each held Relation, by its key, kept between draws. */
  const paths = new Map<string, SVGPathElement>();

  function pathFor(key: string, relation: Relation): SVGPathElement {
    const existing = paths.get(key);
    if (existing) return existing;
    const path = document.createElementNS(svgNamespace, "path");
    path.classList.add("chronographia-relation");
    if (/^[^\s]+$/.test(relation.kind))
      path.classList.add(`chronographia-relation-${relation.kind}`);
    path.dataset.relationFrom = relation.from;
    path.dataset.relationTo = relation.to;
    path.dataset.relationKind = relation.kind;
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    paths.set(key, path);
    return path;
  }

  return {
    element,
    addRelations(added) {
      for (const relation of added) {
        const key = relationKey(relation);
        if (!relations.has(key)) relations.set(key, relation);
      }
    },
    draw(itemBox) {
      for (const [key, relation] of relations) {
        const fromBox = itemBox(relation.from);
        const toBox = itemBox(relation.to);
        if (!fromBox || !toBox) {
          paths.get(key)?.remove();
          continue;
        }
        const path = pathFor(key, relation);
        path.setAttribute("d", pathThrough(elbowPoints(fromBox, toBox), options.cornerRadiusPx));
        if (path.parentNode !== element) element.append(path);
      }
    },
  };
}
