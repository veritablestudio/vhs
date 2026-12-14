import { bindings, defineConfig, exports } from "cf/config";

// The local Postgres (superbia's compose.yaml), in its own database:
// createdb -h localhost -U postgres api_only
export const LOCAL_DATABASE_URL =
  "postgres://postgres:postgres@localhost:5432/api_only";

// One Worker: the API is the main one. Every API is live, so it exports
// realtime's objects and has the database their notes are saved in.
export default defineConfig({
  worker: {
    name: "api-only",
    compatibilityDate: "2026-11-23",
    compatibilityFlags: ["nodejs_compat"], // publish() and Postgres use Node APIs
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
    },
  },
});
