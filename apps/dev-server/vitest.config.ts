import { defineConfig } from "vitest/config";

export default defineConfig({
  // Tests run in Vite's server (SSR) environment, which takes its own conditions, not
  // resolve.conditions. "source" resolves @chronographia/core to its TypeScript sources, as
  // `node --conditions=source` does when the dev server runs, so no build of core is needed
  // and a stale one is never used. The rest are Vite's default server conditions.
  ssr: {
    resolve: {
      conditions: ["source", "module", "node", "development|production"],
    },
  },
  test: {
    environment: "node",
  },
});
