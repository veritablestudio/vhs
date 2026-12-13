import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Context, ExecutionContext } from "hono";
import pg from "pg";

// The app's Postgres, through Drizzle: what services get as db.
type Database = NodePgDatabase;

// Hyperdrive's binding, as the API Worker sees it: a connection string to
// Hyperdrive's pool near the Worker (locally, straight to Postgres).
type DatabaseBinding = { connectionString: string };

// The binding every VHS app names its database: env.DB.
const DATABASE_BINDING = "DB";

// The DB binding, when the Worker has one.
type DatabaseBindingFromEnvInput = { env: unknown };
function databaseBindingFromEnv(
  input: DatabaseBindingFromEnvInput,
): DatabaseBinding | undefined {
  if (typeof input.env !== "object" || input.env === null) {
    return undefined;
  }
  const binding = (input.env as Record<string, unknown>)[DATABASE_BINDING];
  if (typeof binding !== "object" || binding === null) {
    return undefined;
  }
  if (!("connectionString" in binding)) {
    return undefined;
  }
  return binding as DatabaseBinding;
}

// Runs a promise after the response, or now when there's no Worker around
// the request (a test calling app.request without one).
type AfterResponseInput = {
  c: Context;
  promise: Promise<void>;
};
async function afterResponse(input: AfterResponseInput): Promise<void> {
  let executionContext: ExecutionContext | undefined = undefined;
  try {
    executionContext = input.c.executionCtx;
  } catch {
    executionContext = undefined; // Hono throws when there's none
  }
  if (executionContext === undefined) {
    await input.promise;
    return;
  }
  executionContext.waitUntil(input.promise);
}

// A tiny pool, and how to close it. On Workers, closing a socket also
// reports "This socket has been closed" (pg-cloudflare), so errors after
// close are expected; before it, they're real and get logged.
type SmallPool = {
  pool: pg.Pool;
  close: () => Promise<void>;
};
type SmallPoolInput = { connectionString: string };
function smallPool(input: SmallPoolInput): SmallPool {
  const pool = new pg.Pool({
    connectionString: input.connectionString,
    max: 1,
  });
  let closing = false;
  pool.on("error", (error: Error): void => {
    if (closing) {
      return; // the socket we just closed, saying so
    }
    console.error("Postgres dropped an idle connection:", error); // not fatal
  });
  async function close(): Promise<void> {
    closing = true;
    await pool.end();
  }
  return { pool, close };
}

// The app's database for one request, and how to close it after the
// response. One connection, opened only when a query runs: Hyperdrive keeps
// the real pool, so this one stays tiny. None when the Worker has no DB.
type RequestDatabase = {
  db: Database;
  close: () => Promise<void>;
};
type DatabaseForRequestInput = { env: unknown };
function databaseForRequest(
  input: DatabaseForRequestInput,
): RequestDatabase | undefined {
  const binding = databaseBindingFromEnv({ env: input.env });
  if (binding === undefined) {
    return undefined; // no tables, no DB: vhs() checks the two go together
  }
  const small = smallPool({ connectionString: binding.connectionString });
  return { db: drizzle({ client: small.pool }), close: small.close };
}

export {
  afterResponse,
  databaseForRequest,
  smallPool,
  type Database,
  type DatabaseBinding,
  type RequestDatabase,
  type SmallPool,
};
