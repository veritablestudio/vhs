import { defineConfig } from "drizzle-kit";
import { LOCAL_DATABASE_URL } from "./cloudflare.config.ts";

// drizzle-kit: every domain's tables in, committed SQL migrations out to db/.
// `pnpm drizzle-kit generate` writes one; `pnpm drizzle-kit migrate` runs them.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/domain/*/*.sql.ts",
  out: "./db",
  dbCredentials: { url: LOCAL_DATABASE_URL },
});
