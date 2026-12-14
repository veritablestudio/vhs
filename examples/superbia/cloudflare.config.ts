import { bindings, defineConfig, defineWorker, exports } from "cf/config";

// The local Postgres from compose.yaml: dev, tests and migrations use it.
export const LOCAL_DATABASE_URL =
  "postgres://postgres:postgres@localhost:5432/superbia";

// The API Worker: the app's own code. Every resource the app uses goes here.
export const api = defineWorker({
  name: "superbia-api",
  compatibilityDate: "2026-11-23",
  compatibilityFlags: ["nodejs_compat"], // Postgres and Better Auth use Node APIs
  entrypoint: "./src/app/api.worker.ts",
  exports: {
    VhsChannel: exports.durableObject({ storage: "sqlite" }), // realtime: one per channel
    VhsPerson: exports.durableObject({ storage: "sqlite" }), // realtime: one per person
  },
  env: {
    DB: bindings.hyperdrive({
      id: "00000000000000000000000000000000", // the real Hyperdrive's, at deploy
      dev: { connectionString: LOCAL_DATABASE_URL }, // locally, no Hyperdrive
    }),
    EMAIL: bindings.sendEmail(), // locally, each email prints instead of sending
    BETTER_AUTH_SECRET: bindings.secret(), // signs session cookies; locally from .env
    CODE_LIMIT: bindings.rateLimit({
      namespace: "1001", // unique across the Cloudflare account: same number, same counts
      simple: { limit: 5, period: 60 }, // sign-in codes: 5 per email per minute
    }),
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
