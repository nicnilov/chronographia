// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import { createDevServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3001);
// Artificial latency for every response, in milliseconds. A request's `latency` query parameter overrides it.
const latencyMs = Number(process.env.LATENCY_MS ?? 0);

createDevServer({ latencyMs }).listen(port, () => {
  console.log(
    `chronographia dev server listening on http://localhost:${port} (latency ${latencyMs} ms)`,
  );
});
