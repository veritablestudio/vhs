import { bindings, defineConfig, defineWorker } from "cf/config";

// The API Worker: the app's own code. Every resource the app uses goes here.
export const api = defineWorker({
  name: "superbia-api",
  compatibilityDate: "2026-11-23",
  compatibilityFlags: ["nodejs_compat"], // publish() and Postgres use Node APIs
  entrypoint: "./src/app/api.worker.ts",
});

// The web Worker: VHS's code. Serves the built pages and passes /api/* on.
export default defineConfig({
  worker: {
    name: "superbia-web",
    compatibilityDate: "2026-11-23",
    entrypoint: "@veritable/vhs/web.worker",
    assets: { runWorkerFirst: ["/api/*"] },
    env: {
      API: bindings.worker({ worker: api }),
      ASSETS: bindings.assets(),
    },
  },
});
