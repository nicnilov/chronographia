// Relative imports use ".ts": Node runs these files directly via type stripping, with no compile step.
import { createDevServer } from "./server.ts";

const port = Number(process.env.PORT ?? 3001);

createDevServer().listen(port, () => {
  console.log(`chronographia dev server listening on http://localhost:${port}`);
});
