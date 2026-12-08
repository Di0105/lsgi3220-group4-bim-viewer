import { defineConfig } from "vite";

export default defineConfig({
  base: "/lsgi3220-group4-bim-viewer/",
  build: { outDir: "dist", chunkSizeWarningLimit: 1200 },
});
