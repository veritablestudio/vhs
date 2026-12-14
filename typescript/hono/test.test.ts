import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { success } from "../result/index.ts";
import type { Resources } from "./resources.ts";
import { createServer, jsonFromResult } from "./server.ts";
import {
  testDatabasesFromUrl,
  testRateLimit,
  testServer,
  type TestServer,
} from "./test.ts";

// A tiny API that keeps songs in Postgres, the way an app's routes do.
const songs = new Hono<{ Variables: { resources: Resources } }>()
  .get("/", async (c) => {
    const found = await c.var.resources.db.execute<{ title: string }>(
      sql`SELECT title FROM song ORDER BY title`,
    );
    const titles = found.rows.map((row: { title: string }): string => {
      return row.title;
    });
    return jsonFromResult({ c, result: success({ value: titles }) });
  })
  .post("/", async (c) => {
    const body = await c.req.json<{ title: string }>();
    await c.var.resources.db.execute(
      sql`INSERT INTO song (title) VALUES (${body.title})`,
    );
    await c.var.resources.channels.publish({ channel: "song" });
    await c.var.resources.email.send({
      to: "jon@superbia.example",
      subject: "A new song",
      text: `${body.title} was added.`,
    });
    return jsonFromResult({ c, result: success({ value: body.title }) });
  });
const server = createServer({
  routes: [{ path: "/song", route: songs }],
  email: { from: { email: "hello@superbia.example", name: "Superbia" } },
});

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

  it("keeps what the API emailed, without sending it", () => {
    expect(first.emails).toEqual([
      {
        from: { email: "hello@superbia.example", name: "Superbia" },
        to: "jon@superbia.example",
        subject: "A new song",
        text: "Sunday was added.",
      },
    ]);
    expect(second.emails).toEqual([]);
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

describe("testServer's env", () => {
  it("hands the API the app's other bindings", async () => {
    const greeter = new Hono<{ Variables: { resources: Resources } }>().get(
      "/",
      (c) => {
        const env = c.var.resources.env as { GREETING: string };
        return jsonFromResult({ c, result: success({ value: env.GREETING }) });
      },
    );
    const api = await testServer({
      server: createServer({ routes: [{ path: "/hello", route: greeter }] }),
      env: { GREETING: "Louder than words" },
    });
    const response = await api.request({ path: "/api/hello" });
    expect(await response.json()).toEqual({
      ok: true,
      value: "Louder than words",
    });
    await api.close();
  });
});

describe("testRateLimit", () => {
  it("allows the limit per key, then refuses", async () => {
    const limiter = testRateLimit({ limit: 2 });
    const answers: Array<boolean> = [];
    for (const key of ["jon", "jon", "jon", "susan"]) {
      const { success: allowed } = await limiter.limit({ key });
      answers.push(allowed);
    }
    expect(answers).toEqual([true, true, false, true]);
  });
});

describe("testDatabasesFromUrl", () => {
  it("names the template and copies after the app's database", () => {
    const databases = testDatabasesFromUrl({
      url: "postgres://postgres:postgres@localhost:5432/superbia",
    });
    expect(databases.template).toBe("superbia_test");
    expect(databases.copyPrefix).toBe("superbia_test_");
  });

  it("refuses a server that isn't this machine", () => {
    expect(() => {
      return testDatabasesFromUrl({
        url: "postgres://admin:secret@db.superbia.example:5432/superbia",
      });
    }).toThrow("only run against this machine's Postgres");
  });
});
