import { defaultClientConditions, defineConfig } from "vite";

const devServerUrl = process.env.DEV_SERVER_URL ?? "http://localhost:3001";

export default defineConfig({
  resolve: {
    // Use the core package's TypeScript sources directly, so no build is needed.
    conditions: ["source", ...defaultClientConditions],
  },
  server: {
    port: 5173,
    proxy: {
      // The dev page reaches the dev server through /api.
      "/api": {
        target: devServerUrl,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
