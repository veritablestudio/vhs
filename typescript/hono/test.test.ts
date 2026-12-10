import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { success } from "../result/index.ts";
import type { Database } from "./database.ts";
import { publish } from "./publish.ts";
import { createServer, jsonFromResult } from "./server.ts";
import { testServer, type TestServer } from "./test.ts";

// A tiny API that keeps songs in Postgres, the way an app's routes do.
const songs = new Hono<{ Variables: { db: Database } }>()
  .get("/", async (c) => {
    const found = await c.var.db.execute<{ title: string }>(
      sql`SELECT title FROM song ORDER BY title`,
    );
    const titles = found.rows.map((row: { title: string }): string => {
      return row.title;
    });
    return jsonFromResult({ c, result: success({ value: titles }) });
  })
  .post("/", async (c) => {
    const body = await c.req.json<{ title: string }>();
    await c.var.db.execute(
      sql`INSERT INTO song (title) VALUES (${body.title})`,
    );
    publish({ channel: "song" });
    return jsonFromResult({ c, result: success({ value: body.title }) });
  });
const server = createServer({ routes: [{ path: "/song", route: songs }] });

describe("testServer", () => {
  let first: TestServer;
  let second: TestServer;

  beforeAll(async (): Promise<void> => {
    first = await testServer({ server });
    second = await testServer({ server });
    for (const each of [first, second]) {
      await each.db.execute(sql`CREATE TABLE song (title text NOT NULL)`);
    }
  });

  afterAll(async (): Promise<void> => {
    await first.close();
    await second.close();
  });

  it("runs the API on its own copy, through the same db middleware", async () => {
    const added = await first.request({
      path: "/api/song",
      init: {
        method: "POST",
        body: JSON.stringify({ title: "Sunday" }),
        headers: { "content-type": "application/json" },
      },
    });
    expect(added.headers.get("vhs-channels")).toBe("song");
    const listed = await first.request({ path: "/api/song" });
    expect(await listed.json()).toEqual({ ok: true, value: ["Sunday"] });
  });

  it("keeps each copy apart", async () => {
    const listed = await second.request({ path: "/api/song" });
    expect(await listed.json()).toEqual({ ok: true, value: [] });
  });

  it("hands the test the same database the API used", async () => {
    const found = await first.db.execute<{ title: string }>(
      sql`SELECT title FROM song`,
    );
    expect(found.rows).toEqual([{ title: "Sunday" }]);
  });
});
