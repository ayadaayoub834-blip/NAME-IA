import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  resolve: {
    alias: {
      "#tanstack-start-entry": resolve(
        "node_modules/@tanstack/start-client-core/dist/esm/fake-entries/start.js",
      ),
      "#tanstack-router-entry": resolve(
        "node_modules/@tanstack/start-client-core/dist/esm/fake-entries/router.js",
      ),
      "#tanstack-start-plugin-adapters": resolve(
        "node_modules/@tanstack/start-client-core/dist/esm/empty-plugin-adapters.js",
      ),
      "tanstack-start-manifest:v": resolve("src/shims/tanstack-start-manifest.ts"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
