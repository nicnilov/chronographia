import { createTimeline } from "@chronographia/core";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

createTimeline({ container: requireElement("timeline") });

const status = requireElement("dev-server-status");
fetch("/api/health")
  .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
  .then((body: { status: string }) => {
    status.textContent = body.status;
  })
  .catch(() => {
    status.textContent = "unreachable (start it with `pnpm dev:server`)";
  });
