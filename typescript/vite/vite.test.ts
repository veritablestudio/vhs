import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { findDomains, type Domain } from "./domain.ts";
import { databaseProblems } from "./vite.ts";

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
