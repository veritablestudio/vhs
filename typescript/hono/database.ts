import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Context, ExecutionContext, Next } from "hono";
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

// A db for a Worker with no DB binding: any use says what's missing.
function missingDatabase(): Database {
  return new Proxy({} as Database, {
    get: (): never => {
      throw new Error(
        `This API Worker has no database: add ${DATABASE_BINDING}: bindings.hyperdrive({ ... }) to its env in cloudflare.config.ts.`,
      );
    },
  });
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

// One connection per request, opened only when a query runs, closed after
// the response. Hyperdrive keeps the real pool, so this one stays tiny.
async function databaseMiddleware(c: Context, next: Next): Promise<void> {
  const binding = databaseBindingFromEnv({ env: c.env });
  if (binding === undefined) {
    c.set("db", missingDatabase());
    await next();
    return;
  }
  const small = smallPool({ connectionString: binding.connectionString });
  c.set("db", drizzle({ client: small.pool }));
  try {
    await next();
  } finally {
    await afterResponse({ c, promise: small.close() });
  }
}

export {
  databaseMiddleware,
  smallPool,
  type Database,
  type DatabaseBinding,
  type SmallPool,
};
