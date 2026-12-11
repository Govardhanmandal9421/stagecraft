import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

function getAvailableCategoryImages(): string[] {
  const imagesDir = path.resolve(__dirname, "public/images");
  if (!fs.existsSync(imagesDir)) {
    return [];
  }
  return fs
    .readdirSync(imagesDir)
    .filter((file) => file.toLowerCase().endsWith(".jpg"))
    .map((file) => file.slice(0, -4).toLowerCase());
}

export default defineConfig({
  plugins: [react()],
  define: {
    __AVAILABLE_CATEGORY_IMAGES__: JSON.stringify(getAvailableCategoryImages()),
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    css: true,
  },
});
