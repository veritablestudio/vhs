import { bindings, defineConfig, defineWorker } from "cf/config";

// The local Postgres from compose.yaml: dev, tests and migrations use it.
export const LOCAL_DATABASE_URL =
  "postgres://postgres:postgres@localhost:5432/superbia";

// The API Worker: the app's own code. Every resource the app uses goes here.
export const api = defineWorker({
  name: "superbia-api",
  compatibilityDate: "2026-11-23",
  compatibilityFlags: ["nodejs_compat"], // publish() and Postgres use Node APIs
  entrypoint: "./src/app/api.worker.ts",
  env: {
    DB: bindings.hyperdrive({
      id: "00000000000000000000000000000000", // the real Hyperdrive's, at deploy
      dev: { connectionString: LOCAL_DATABASE_URL }, // locally, no Hyperdrive
    }),
    EMAIL: bindings.sendEmail(), // locally, each email prints instead of sending
  },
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
