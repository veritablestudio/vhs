import { bindings, defineConfig } from "cf/config";

// One Worker: VHS's web Worker, serving the built pages. No API.
export default defineConfig({
  worker: {
    name: "web-only",
    compatibilityDate: "2026-11-23",
    entrypoint: "@veritable/vhs/web.worker",
    assets: { runWorkerFirst: ["/api/*"] },
    env: { ASSETS: bindings.assets() },
  },
});
