import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vite-plus/test";
import { success } from "../result/index.ts";
import { channelsForRequest } from "./channels.ts";
import type { Resources } from "./resources.ts";
import { createServer, jsonFromResult } from "./server.ts";

const api = new Hono<{ Variables: { resources: Resources } }>()
  .get("/songs", (c) => {
    return jsonFromResult({
      c,
      result: success({ value: ["30/90", "Sunday"] }),
    });
  })
  .post("/songs", (c) => {
    c.var.resources.channels.publish({ channel: "song/30-90" });
    return jsonFromResult({ c, result: success({ value: "30/90" }) });
  })
  .get("/broken", () => {
    throw new Error("the diner burned down");
  })
  .get("/locked", () => {
    throw new HTTPException(403, { message: "Members only." });
  });
const app = createServer({ routes: [{ path: "", route: api }] });

type RequestInput = { path: string };
async function request(input: RequestInput): Promise<Response> {
  return await app.request(input.path);
}

describe("createServer", () => {
  it("serves the api at /api", async () => {
    const response = await request({ path: "/api/songs" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      value: ["30/90", "Sunday"],
    });
  });

  it("answers an unknown api path with a notFound Result", async () => {
    const response = await request({ path: "/api/nope" });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        category: "notFound",
        code: "noSuchRoute",
        message: "Not found.",
      },
    });
  });

  it("hides a thrown error behind an internal Result", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await request({ path: "/api/broken" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        category: "internal",
        code: "unexpected",
        message: "Something went wrong.",
      },
    });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("maps an HTTPException's status to its category", async () => {
    const response = await request({ path: "/api/locked" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      error: {
        category: "forbidden",
        code: "forbidden",
        message: "Members only.",
      },
    });
  });

  it("passes the Worker's bindings to the api", async () => {
    const greeter = new Hono<{ Bindings: { GREETING: string } }>().get(
      "/hello",
      (c) => {
        return jsonFromResult({
          c,
          result: success({ value: c.env.GREETING }),
        });
      },
    );
    const server = createServer({ routes: [{ path: "", route: greeter }] });
    const response = await server.request(
      "/api/hello",
      {},
      { GREETING: "Louder than words" },
    );
    expect(await response.json()).toEqual({
      ok: true,
      value: "Louder than words",
    });
  });

  it("mounts each domain's routes under its own path", async () => {
    const song = new Hono().get("/:slug", (c) => {
      return jsonFromResult({
        c,
        result: success({ value: c.req.param("slug") }),
      });
    });
    const room = new Hono().get("/", (c) => {
      return jsonFromResult({ c, result: success({ value: "rooms" }) });
    });
    const server = createServer({
      routes: [
        { path: "/song", route: song },
        { path: "/room", route: room },
      ],
    });
    expect(await (await server.request("/api/song/sunday")).json()).toEqual({
      ok: true,
      value: "sunday",
    });
    expect(await (await server.request("/api/room")).json()).toEqual({
      ok: true,
      value: "rooms",
    });
  });

  it("builds the app's context once per request, for routes to read", async () => {
    type Context = { user: { name: string } | null };
    const whoami = new Hono<{ Variables: { context: Context } }>().get(
      "/",
      (c) => {
        return jsonFromResult({
          c,
          result: success({ value: c.var.context.user?.name }),
        });
      },
    );
    const server = createServer<Context>({
      routes: [{ path: "/whoami", route: whoami }],
      contextFromRequest: ({ request }): Context => {
        const name = request.headers.get("x-name");
        if (name === null) {
          return { user: null };
        }
        return { user: { name } };
      },
    });
    const response = await server.request("/api/whoami", {
      headers: { "x-name": "Susan" },
    });
    expect(await response.json()).toEqual({ ok: true, value: "Susan" });
  });

  it("answers /api/context with the request's context", async () => {
    const server = createServer({
      routes: [],
      contextFromRequest: () => {
        return { user: null, stage: "local" };
      },
    });
    const response = await server.request("/api/context");
    expect(await response.json()).toEqual({
      ok: true,
      value: { user: null, stage: "local" },
    });
  });

  it("uses an empty context when the app doesn't build one", async () => {
    const response = await request({ path: "/api/context" });
    expect(await response.json()).toEqual({ ok: true, value: {} });
  });

  it("adds a request id to every response", async () => {
    const response = await request({ path: "/api/songs" });
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("never lets an answer be cached", async () => {
    const response = await request({ path: "/api/songs" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers any path outside /api with a notFound Result", async () => {
    const response = await request({ path: "/songs/rent" });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { category: "notFound", code: "noSuchRoute" },
    });
  });
});

describe("resources.channels", () => {
  it("names the channel and its parents in the response", async () => {
    const response = await app.request("/api/songs", { method: "POST" });
    expect(response.headers.get("vhs-channels")).toBe("song,song/30-90");
  });

  it("adds no header when nothing was published", async () => {
    const response = await request({ path: "/api/songs" });
    expect(response.headers.get("vhs-channels")).toBeNull();
  });

  it("refuses a channel name a header can't carry", () => {
    const { channels } = channelsForRequest();
    expect((): void => {
      channels.publish({ channel: "song/thirty ninety" });
    }).toThrow(/can't be a channel/);
  });
});

describe("resources", () => {
  it("hands services the Worker's own bindings as env", async () => {
    const greeter = new Hono<{ Variables: { resources: Resources } }>().get(
      "/hello",
      (c) => {
        const env = c.var.resources.env as { GREETING: string };
        return jsonFromResult({ c, result: success({ value: env.GREETING }) });
      },
    );
    const server = createServer({ routes: [{ path: "", route: greeter }] });
    const response = await server.request(
      "/api/hello",
      {},
      { GREETING: "Louder than words" },
    );
    expect(await response.json()).toEqual({
      ok: true,
      value: "Louder than words",
    });
  });

  it("says how to add a database when the Worker has none", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const lister = new Hono<{ Variables: { resources: Resources } }>().get(
      "/",
      async (c) => {
        await c.var.resources.db.execute("SELECT 1");
        return jsonFromResult({ c, result: success({ value: "never" }) });
      },
    );
    const server = createServer({ routes: [{ path: "", route: lister }] });
    const response = await server.request("/api");
    expect(response.status).toBe(500);
    expect(String(log.mock.calls[0]?.[1])).toContain(
      "add DB: bindings.hyperdrive()",
    );
    log.mockRestore();
  });
});

describe("middleware", () => {
  it("runs the app's middleware after the context, before the routes", async () => {
    const seen: Array<unknown> = [];
    const server = createServer({
      routes: [{ path: "", route: api }],
      contextFromRequest: (): { user: string } => {
        return { user: "jon" };
      },
      middleware: [
        async (c, next): Promise<void> => {
          seen.push(c.var.context);
          await next();
        },
      ],
    });
    const response = await server.request("/api/songs");
    expect(response.status).toBe(200);
    expect(seen).toEqual([{ user: "jon" }]);
  });
});
