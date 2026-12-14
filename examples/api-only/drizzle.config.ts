import { VHS_TABLES } from "@veritable/vhs/tables";
import { defineConfig } from "drizzle-kit";
import { LOCAL_DATABASE_URL } from "./cloudflare.config.ts";

// drizzle-kit: VHS's own tables (the outbox) in, committed SQL migrations
// out to db/. This app has no tables of its own yet.
export default defineConfig({
  dialect: "postgresql",
  schema: [VHS_TABLES],
  out: "./db",
  dbCredentials: { url: LOCAL_DATABASE_URL },
});
