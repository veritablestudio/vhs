import { defineConfig } from "cf/config";

// One Worker: the API is the main one.
export default defineConfig({
  worker: {
    name: "api-only",
    compatibilityDate: "2026-11-23",
    entrypoint: "./src/app/api.worker.ts",
  },
});
