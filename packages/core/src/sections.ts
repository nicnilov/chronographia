import type { Section } from "./data-source.ts";
import type { Item } from "./item.ts";
import { createThreadBand, type ThreadBand } from "./placement.ts";
import type { TimeModel } from "./time-model.ts";
import type { VisibleRange } from "./visible-range.ts";

/**
 * A Thread divided into Sections by a Tag key: one labelled division per value in the Thread's
 * Section list, top to bottom in the list's order, each stacking its own Items into its own
 * Tiers. `Kind` is the union of the Milestone kinds declared on the Timeline.
 */
export interface SectionedThread<Kind extends string = string, Data = unknown>
  extends ThreadBand<Kind, Data> {
  /**
   * Divides the Thread into these Sections, each drawn even while it has no Items. Every window
   * response carries the Thread's whole Section list, which panning doesn't change, so only the
   * first non-empty list is taken and the Sections don't change while the viewer pans. An empty
   * list is passed over, so a response without Sections doesn't leave the Thread without them.
   * A Filter change will have to replace the Sections (a later ticket).
   */
  showSections(sections: readonly Section[]): void;
}

/** A Section as drawn: its value, and the band its Items are stacked in. */
interface DrawnSection<Kind extends string, Data> {
  readonly value: string;
  readonly band: ThreadBand<Kind, Data>;
}

/**
 * Creates a Thread divided by the Tag key `groupBy`. An Item is drawn in the Section of its value
 * for that key. For now an Item with several values is drawn only in the first of their Sections
 * in the list (#31), and one with no value in the list is not drawn (#32).
 */
export function createSectionedThread<Kind extends string, Data>(
  groupBy: string,
  milestoneKinds: readonly Kind[],
  timeModel: TimeModel,
): SectionedThread<Kind, Data> {
  const element = document.createElement("div");
  element.className = "chronographia-thread";
  element.style.position = "relative";

  let drawnSections: readonly DrawnSection<Kind, Data>[] | undefined;

  function drawSection(section: Section): DrawnSection<Kind, Data> {
    const sectionElement = document.createElement("div");
    sectionElement.className = "chronographia-section";
    sectionElement.dataset.sectionValue = section.value;

    const label = document.createElement("div");
    label.className = "chronographia-section-label";
    label.textContent = section.value;

    const band = createThreadBand<Kind, Data>(milestoneKinds, timeModel);
    // The band is the Section's, not a Thread of its own.
    band.element.className = "chronographia-section-items";

    sectionElement.append(label, band.element);
    element.append(sectionElement);
    return { value: section.value, band };
  }

  /** The Section an Item is drawn in: the first in the list that it has a value for. */
  function sectionOf(item: Item<Kind, Data>): DrawnSection<Kind, Data> | undefined {
    // Object.hasOwn, so a key like "constructor" cannot match a built-in property.
    const values = Object.hasOwn(item.tags, groupBy) ? item.tags[groupBy] : undefined;
    if (values === undefined) return undefined;
    return drawnSections?.find((section) => values.includes(section.value));
  }

  function bands(): ThreadBand<Kind, Data>[] {
    return (drawnSections ?? []).map((section) => section.band);
  }

  return {
    element,
    showSections(sections) {
      if (drawnSections !== undefined || sections.length === 0) return;
      drawnSections = sections.map(drawSection);
    },
    addItems(items: readonly Item<Kind, Data>[], range: VisibleRange) {
      const itemsBySection = new Map<DrawnSection<Kind, Data>, Item<Kind, Data>[]>();
      for (const item of items) {
        const section = sectionOf(item);
        if (section === undefined) continue;
        const inSection = itemsBySection.get(section) ?? [];
        inSection.push(item);
        itemsBySection.set(section, inSection);
      }
      for (const [section, inSection] of itemsBySection) section.band.addItems(inSection, range);
    },
    position(range) {
      // Every Section is positioned, whether or not an earlier one restacked.
      return bands()
        .map((band) => band.position(range))
        .some(Boolean);
    },
    placedItemAt(node) {
      for (const band of bands()) {
        const placed = band.placedItemAt(node);
        if (placed) return placed;
      }
      return undefined;
    },
    placedItemWithId(id) {
      for (const band of bands()) {
        const placed = band.placedItemWithId(id);
        if (placed) return placed;
      }
      return undefined;
    },
  };
}
