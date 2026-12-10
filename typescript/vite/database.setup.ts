import { access } from "node:fs/promises";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import {
  runAdmin,
  TEST_DATABASE_URL_KEY,
  testDatabasesFromUrl,
} from "../hono/test.ts";

// Where an app keeps its migrations: committed SQL, written by drizzle-kit.
const MIGRATIONS_FOLDER = "db";

// Whether a folder exists.
type FolderExistsInput = { path: string };
async function folderExists(input: FolderExistsInput): Promise<boolean> {
  try {
    await access(input.path);
    return true;
  } catch {
    return false;
  }
}

// The copies earlier runs left behind, so each run starts clean.
type LeftoverCopiesInput = {
  serverUrl: string;
  copyPrefix: string;
};
async function leftoverCopies(
  input: LeftoverCopiesInput,
): Promise<Array<string>> {
  const client = new pg.Client({ connectionString: input.serverUrl });
  await client.connect();
  try {
    const found = await client.query<{ datname: string }>(
      "SELECT datname FROM pg_database WHERE starts_with(datname, $1)",
      [input.copyPrefix],
    );
    return found.rows.map((row: { datname: string }): string => {
      return row.datname;
    });
  } finally {
    await client.end();
  }
}

// What vp test hands a global setup: the project, with its config.
type TestProject = {
  config: {
    root: string;
    env: Record<string, string | undefined>;
  };
};

// Once per test run: drops last run's copies, rebuilds the template, and
// migrates it, so every test file's copy starts from the same empty tables.
async function setup(project: TestProject): Promise<void> {
  const url = project.config.env[TEST_DATABASE_URL_KEY];
  if (url === undefined) {
    return;
  }
  const databases = testDatabasesFromUrl({ url });
  const leftovers = await leftoverCopies({
    serverUrl: databases.serverUrl,
    copyPrefix: databases.copyPrefix,
  });
  const drops = leftovers.map((name: string): string => {
    return `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`;
  });
  await runAdmin({
    serverUrl: databases.serverUrl,
    statements: [
      ...drops,
      `DROP DATABASE IF EXISTS "${databases.template}" WITH (FORCE)`,
      `CREATE DATABASE "${databases.template}"`,
    ],
  });

  const migrationsFolder = join(project.config.root, MIGRATIONS_FOLDER);
  if (!(await folderExists({ path: migrationsFolder }))) {
    return;
  }
  const pool = new pg.Pool({
    connectionString: databases.urlFor({ name: databases.template }),
    max: 1,
  });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder });
  } finally {
    await pool.end();
  }
}

export default setup;
