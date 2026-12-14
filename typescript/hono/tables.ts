// @veritable/vhs/tables: where VHS's own Postgres tables are, for the
// app's drizzle.config.ts: schema: ["./src/domain/*/*.sql.ts", VHS_TABLES].
import { extname, join } from "node:path";

// The outbox's file: .ts here, .js once packed for npm.
const VHS_TABLES = join(
  import.meta.dirname,
  `outbox${extname(import.meta.filename)}`,
);

export { VHS_TABLES };
