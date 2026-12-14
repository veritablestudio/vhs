import { VHS_TABLES } from "@veritable/vhs/tables";
import { defineConfig } from "drizzle-kit";
import { LOCAL_DATABASE_URL } from "./cloudflare.config.ts";

// drizzle-kit: every domain's tables and VHS's own (the outbox) in,
// committed SQL migrations out to db/.
// `pnpm vp exec drizzle-kit generate --name <what>` writes one;
// `pnpm vp run migrate` runs them.
export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/domain/*/*.sql.ts", VHS_TABLES],
  out: "./db",
  dbCredentials: { url: LOCAL_DATABASE_URL },
});
