// @veritable/vhs/hono/test: what an app's tests import, never its Worker.
import { drizzle } from "drizzle-orm/node-postgres";
import type { ExecutionContext, Hono } from "hono";
import { smallPool, type Database } from "./database.ts";
import type { Email, EmailBinding } from "./email.ts";
import { TEST_DATABASE_URL_KEY } from "./test.env.ts";

// What a database's name may hold, so it's safe to write into SQL.
const DATABASE_NAME_PATTERN = /^[a-z0-9_]+$/;

// The databases tests use, all on the app's own Postgres. From
// .../superbia: the template superbia_test, its copies superbia_test_<id>.
type TestDatabases = {
  serverUrl: string; // the server's own "postgres" database, for admin
  template: string; // "superbia_test": migrated, empty, rebuilt each run
  copyPrefix: string; // "superbia_test_": one copy per test file
  urlFor: (details: { name: string }) => string;
};

// The test databases for an app's database URL.
// The only hosts tests may touch: a typo can't drop a real server's databases.
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

type TestDatabasesFromUrlInput = { url: string };
function testDatabasesFromUrl(input: TestDatabasesFromUrlInput): TestDatabases {
  const parsed = new URL(input.url);
  if (!LOCAL_HOSTS.includes(parsed.hostname)) {
    throw new Error(
      `Tests create and drop databases, so they only run against this machine's Postgres, not ${parsed.hostname}. Point ${TEST_DATABASE_URL_KEY} at localhost.`,
    );
  }
  const name = parsed.pathname.slice(1);
  if (!DATABASE_NAME_PATTERN.test(name)) {
    throw new Error(
      `"${name}" can't name the app's database: use lowercase letters, digits and _, like "superbia".`,
    );
  }
  function urlFor(details: { name: string }): string {
    const copy = new URL(input.url);
    copy.pathname = `/${details.name}`;
    return copy.toString();
  }
  return {
    serverUrl: urlFor({ name: "postgres" }),
    template: `${name}_test`,
    copyPrefix: `${name}_test_`,
    urlFor,
  };
}

// Runs SQL on the server's admin database, then disconnects.
type RunAdminInput = {
  serverUrl: string;
  statements: Array<string>;
};
async function runAdmin(input: RunAdminInput): Promise<void> {
  const admin = smallPool({ connectionString: input.serverUrl });
  try {
    for (const statement of input.statements) {
      await admin.pool.query(statement);
    }
  } finally {
    await admin.close();
  }
}

// The API, its database, and its own Postgres copy, for one test file.
type TestServer = {
  request: (details: { path: string; init?: RequestInit }) => Promise<Response>;
  db: Database; // the same copy the API uses, to set up and check rows
  emails: Array<Email>; // every email the API sent, oldest first, never delivered
  close: () => Promise<void>; // drops the copy: call it in afterAll
};

// Cloudflare's rate limiter, for tests: allows `limit` calls per key, then
// refuses, and never resets on its own. Pass it in testServer's env.
type TestRateLimit = {
  limit: (details: { key: string }) => Promise<{ success: boolean }>;
};
type TestRateLimitInput = { limit: number };
function testRateLimit(input: TestRateLimitInput): TestRateLimit {
  const counts = new Map<string, number>();
  return {
    limit: (details: { key: string }): Promise<{ success: boolean }> => {
      let count = counts.get(details.key);
      if (count === undefined) {
        count = 0;
      }
      counts.set(details.key, count + 1);
      return Promise.resolve({ success: count < input.limit });
    },
  };
}

// The API Worker's ctx.exports inside workerd, where tests run, so publish
// and the socket reach the real realtime objects. None in plain Node.
async function workerExports(): Promise<unknown> {
  const module = "cloudflare:workers"; // a name, so Vite doesn't resolve it in Node
  try {
    const workers = (await import(/* @vite-ignore */ module)) as {
      exports?: unknown;
    };
    return workers.exports;
  } catch {
    return undefined;
  }
}

// A fresh copy of the migrated template for this test file, and the API
// running on it through the same middleware as production. env adds the
// app's other bindings: secrets, rate limiters.
type TestServerInput = {
  // oxlint-disable-next-line typescript/no-explicit-any -- any app's server
  server: Hono<any>;
  env?: Record<string, unknown>;
};
async function testServer(input: TestServerInput): Promise<TestServer> {
  const url = process.env[TEST_DATABASE_URL_KEY];
  if (url === undefined) {
    throw new Error(
      "testServer needs the app's database: pass vhs({ databaseUrl }) in vite.config.ts, and run tests with vp test.",
    );
  }
  const databases = testDatabasesFromUrl({ url });
  const name = `${databases.copyPrefix}${crypto.randomUUID().replaceAll("-", "")}`;
  await runAdmin({
    serverUrl: databases.serverUrl,
    statements: [`CREATE DATABASE "${name}" TEMPLATE "${databases.template}"`],
  });
  const copyUrl = databases.urlFor({ name });
  const emails: Array<Email> = [];
  const outbox: EmailBinding = {
    send: (email: Email): Promise<{ messageId: string }> => {
      emails.push(email);
      return Promise.resolve({ messageId: `test-${emails.length}` });
    },
  };
  const env = {
    ...input.env,
    DB: { connectionString: copyUrl }, // what Hyperdrive hands a Worker
    EMAIL: outbox, // in place of Cloudflare's, so nothing leaves the machine
  };
  const testPool = smallPool({ connectionString: copyUrl });
  const exports = await workerExports();

  async function request(details: {
    path: string;
    init?: RequestInit;
  }): Promise<Response> {
    const afterResponse: Array<Promise<unknown>> = [];
    const executionContext = {
      waitUntil: (promise: Promise<unknown>): void => {
        afterResponse.push(promise);
      },
      passThroughOnException: (): void => {},
      props: {},
      exports,
    } as ExecutionContext;
    const response = await input.server.request(
      details.path,
      details.init,
      env,
      executionContext,
    );
    await Promise.all(afterResponse);
    return response;
  }

  async function close(): Promise<void> {
    await testPool.close();
    await runAdmin({
      serverUrl: databases.serverUrl,
      statements: [`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`],
    });
  }

  return { request, db: drizzle({ client: testPool.pool }), emails, close };
}

export {
  TEST_DATABASE_URL_KEY,
  runAdmin,
  testDatabasesFromUrl,
  testRateLimit,
  testServer,
  type TestRateLimit,
  type TestServer,
};
