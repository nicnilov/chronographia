import type { CardItemDetails, CardRenderer, HistoricalDate } from "@chronographia/core";

/**
 * The dev page's own Card renderer, as a host would write one: the Item's image and title, its
 * Milestones in the declared order, its short description, and then its Item Details, which
 * the library fills in by calling the renderer again once they arrive. The library still opens,
 * closes and places the Card around it. Styled by the page's `.dev-card-*` rules.
 */
export function hostCardRenderer<Kind extends string>(
  milestoneKinds: readonly Kind[],
): CardRenderer<Kind> {
  return ({ item, itemDetails }) => {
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

    content.append(image, title, milestones, description, itemDetailsContent(itemDetails));
    return content;
  };
}

/**
 * The Item Details part of the dev page's Card: a loading note until they arrive (shown for as
 * long as the page's ?latency= delays them), then the long description and extra images, or a
 * note that they could not be loaded.
 */
function itemDetailsContent(itemDetails: CardItemDetails): Node {
  const section = document.createElement("section");
  section.className = `dev-card-details dev-card-details-${itemDetails.status}`;
  if (itemDetails.status === "loading") {
    section.setAttribute("aria-busy", "true");
    section.textContent = "Loading details\u2026";
    return section;
  }
  if (itemDetails.status === "failed") {
    section.textContent = "Could not load the details from the dev server.";
    return section;
  }
  const { longDescription, images } = itemDetails.details;
  if (longDescription === "" && images.length === 0) {
    section.textContent = "No further details.";
    return section;
  }
  const paragraph = document.createElement("p");
  paragraph.textContent = longDescription;
  section.append(paragraph);
  for (const { url, caption } of images) {
    const figure = document.createElement("figure");
    const picture = document.createElement("img");
    picture.src = url;
    picture.alt = caption;
    const figcaption = document.createElement("figcaption");
    figcaption.textContent = caption;
    figure.append(picture, figcaption);
    section.append(figure);
  }
  return section;
}
