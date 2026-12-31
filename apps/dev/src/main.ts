import { createTimeline, type Item } from "@chronographia/core";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

createTimeline({ container: requireElement("timeline") });

// The page's own ?latency= is passed on to the dev server, so loading can be watched.
const latency = new URLSearchParams(location.search).get("latency");
function apiUrl(path: string): string {
  return latency === null ? `/api${path}` : `/api${path}?latency=${encodeURIComponent(latency)}`;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(apiUrl(path));
  if (!response.ok) throw new Error(`GET ${path} failed with ${response.status}`);
  return (await response.json()) as T;
}

const unreachable = "unreachable (start it with `pnpm dev:server`)";

const statusElement = requireElement("dev-server-status");
getJson<{ status: string }>("/health")
  .then((body) => {
    statusElement.textContent = body.status;
  })
  .catch(() => {
    statusElement.textContent = unreachable;
  });

function describeMilestones(item: Item): string {
  return Object.entries(item.milestones)
    .map(([name, historicalDate]) => `${name} ${historicalDate.date}`)
    .join(" · ");
}

const itemsStatusElement = requireElement("items-status");
const itemsElement = requireElement("items");
const startedAt = performance.now();
getJson<{ items: Item[] }>("/items")
  .then((body) => {
    const elapsedMs = Math.round(performance.now() - startedAt);
    itemsStatusElement.textContent = `Loaded ${body.items.length} Items in ${elapsedMs} ms.`;
    itemsElement.replaceChildren(
      ...body.items.map((item) => {
        const itemElement = document.createElement("li");
        const title = document.createElement("strong");
        title.textContent = item.title;
        itemElement.append(title, ` — ${item.description} (${describeMilestones(item)})`);
        return itemElement;
      }),
    );
  })
  .catch(() => {
    itemsStatusElement.textContent = `Could not load Items: dev server ${unreachable}`;
  });
