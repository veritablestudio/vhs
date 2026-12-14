import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { findDomains, type Domain } from "./domain.ts";
import { databaseProblems, realtimeProblems } from "./vite.ts";

describe("databaseProblems", () => {
  let root = "";
  let domains: Array<Domain> = [];

  beforeAll(async (): Promise<void> => {
    root = await mkdtemp(join(tmpdir(), "vhs-database-"));
    await mkdir(join(root, "src/domain/song"), { recursive: true });
    await writeFile(join(root, "src/domain/song/song.sql.ts"), "");
    domains = await findDomains({ root });
  });

  afterAll(async (): Promise<void> => {
    await rm(root, { recursive: true, force: true });
  });

  it("stops an app with tables and no DB binding", async () => {
    const problems = await databaseProblems({
      root,
      domains,
      worker: { name: "api", env: {} },
    });
    expect(problems).toEqual([
      "src/domain/song/song.sql.ts has tables, but the API Worker has no database. In cloudflare.config.ts, add DB: bindings.hyperdrive({ id, dev: { connectionString } }) to its env.",
    ]);
  });

  it("lets it through once DB is a Hyperdrive binding", async () => {
    const problems = await databaseProblems({
      root,
      domains,
      worker: { name: "api", env: { DB: { type: "hyperdrive", id: "x" } } },
    });
    expect(problems).toEqual([]);
  });

  it("asks nothing of an app without tables", async () => {
    const problems = await databaseProblems({
      root,
      domains: [],
      worker: undefined,
    });
    expect(problems).toEqual([]);
  });
});

describe("realtimeProblems", () => {
  const LIVE_EXPORTS = {
    VhsChannel: { type: "durable-object", storage: "sqlite" },
    VhsPerson: { type: "durable-object", storage: "sqlite" },
  };
  const DATABASE = { DB: { type: "hyperdrive", id: "x" } };

  it("asks nothing of a site", () => {
    expect(realtimeProblems({ worker: undefined })).toEqual([]);
  });

  it("lets an API through with both objects and a database", () => {
    expect(
      realtimeProblems({
        worker: { name: "api", env: DATABASE, exports: LIVE_EXPORTS },
      }),
    ).toEqual([]);
  });

  it("stops an API missing the objects, or the database", () => {
    const problems = realtimeProblems({
      worker: {
        name: "api",
        env: {},
        exports: {
          VhsPerson: LIVE_EXPORTS.VhsPerson,
        },
      },
    });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("doesn't export VhsChannel,");
    expect(problems[1]).toContain("needs a database");
  });
});
