import type { CardRenderer, HistoricalDate } from "@chronographia/core";

/**
 * The dev page's own Card renderer, as a host would write one: the Item's image and title, its
 * Milestones in the declared order, and its short description. The library still opens, closes
 * and places the Card around it. Styled by the page's `.dev-card-*` rules.
 */
export function hostCardRenderer<Kind extends string>(
  milestoneKinds: readonly Kind[],
): CardRenderer<Kind> {
  return ({ item }) => {
    const content = document.createDocumentFragment();

    const image = document.createElement("img");
    image.className = "dev-card-image";
    image.src = item.imageUrl;
    image.alt = "";

    const title = document.createElement("h2");
    title.className = "dev-card-title";
    title.textContent = item.title;

    const milestones = document.createElement("dl");
    milestones.className = "dev-card-milestones";
    const byKind: Readonly<Partial<Record<Kind, HistoricalDate>>> = item.milestones;
    for (const kind of milestoneKinds) {
      const milestone = byKind[kind];
      if (!milestone) continue;
      const term = document.createElement("dt");
      term.textContent = kind.replaceAll("-", " ");
      const date = document.createElement("dd");
      date.textContent = milestone.date;
      milestones.append(term, date);
    }

    const description = document.createElement("p");
    description.className = "dev-card-description";
    description.textContent = item.description;

    content.append(image, title, milestones, description);
    return content;
  };
}
