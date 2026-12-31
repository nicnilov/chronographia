// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import { createDevServer, parseLatency } from "./server.ts";

const port = Number(process.env.PORT ?? 3001);
// Artificial latency for every response, in milliseconds. A request's `latency` query parameter overrides it.
const latencyMs = process.env.LATENCY_MS === undefined ? 0 : parseLatency(process.env.LATENCY_MS);
if (latencyMs === undefined) {
  console.error(
    `Invalid LATENCY_MS "${process.env.LATENCY_MS}": expected a non-negative number of milliseconds.`,
  );
  process.exit(1);
}

createDevServer({ latencyMs }).listen(port, () => {
  console.log(
    `chronographia dev server listening on http://localhost:${port} (latency ${latencyMs} ms)`,
  );
});
