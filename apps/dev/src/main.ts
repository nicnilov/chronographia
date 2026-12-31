import { createTimeline } from "@chronographia/core";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

createTimeline({ container: requireElement("timeline") });

const statusElement = requireElement("dev-server-status");
fetch("/api/health")
  .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
  .then((body: { status: string }) => {
    statusElement.textContent = body.status;
  })
  .catch(() => {
    statusElement.textContent = "unreachable (start it with `pnpm dev:server`)";
  });
