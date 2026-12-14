import { Hono, type ExecutionContext } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vite-plus/test";
import { success } from "../result/index.ts";
import { channelsForRequest } from "./channels.ts";
import type { Resources } from "./resources.ts";
import { appendHeaders, createServer, jsonFromResult } from "./server.ts";

const api = new Hono<{ Variables: { resources: Resources } }>()
  .get("/songs", (c) => {
    return jsonFromResult({
      c,
      result: success({ value: ["30/90", "Sunday"] }),
    });
  })
  .post("/songs", async (c) => {
    await c.var.resources.channels.publish({ channel: "song/30-90" });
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
      contextFromRequest: ({ request }): { context: Context } => {
        const name = request.headers.get("x-name");
        if (name === null) {
          return { context: { user: null } };
        }
        return { context: { user: { name } } };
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
        return { context: { user: null, stage: "local" } };
      },
    });
    const response = await server.request("/api/context");
    expect(await response.json()).toEqual({
      ok: true,
      value: { user: null, stage: "local" },
    });
  });

  it("puts the headers reading the context produced on the response", async () => {
    const server = createServer({
      routes: [{ path: "", route: api }],
      contextFromRequest: () => {
        const headers = new Headers();
        headers.append("set-cookie", "session=30-90; Path=/; HttpOnly");
        headers.append("set-cookie", "theme=dark; Path=/");
        return { context: { user: null }, headers };
      },
    });
    const response = await server.request("/api/songs");
    expect(response.headers.getSetCookie()).toEqual([
      "session=30-90; Path=/; HttpOnly",
      "theme=dark; Path=/",
    ]);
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

  it("refuses a channel name a header can't carry", async () => {
    const { channels } = channelsForRequest({
      db: (): never => {
        throw new Error("no database in this test");
      },
      objects: undefined,
      userId: (): null => {
        return null;
      },
    });
    await expect(
      channels.publish({ channel: "song/thirty ninety" }),
    ).rejects.toThrow(/can't be a channel/);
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

describe("resources.auth", () => {
  type Auth = { origin: string; db: unknown };
  const whoBuilt = new Hono<{ Variables: { resources: Resources } }>().get(
    "/",
    (c) => {
      const first = c.var.resources.auth as Auth;
      const second = c.var.resources.auth as Auth;
      return jsonFromResult({
        c,
        result: success({
          value: { origin: first.origin, same: first === second },
        }),
      });
    },
  );

  it("builds the app's auth once per request, from the other resources", async () => {
    let built = 0;
    const server = createServer({
      routes: [{ path: "/who", route: whoBuilt }],
      auth: ({ resources, baseUrl }): Auth => {
        built = built + 1;
        return { origin: baseUrl, db: resources.db };
      },
    });
    const response = await server.request("http://superbia.example/api/who");
    expect(await response.json()).toEqual({
      ok: true,
      value: { origin: "http://superbia.example", same: true },
    });
    expect(built).toBe(1);
  });

  it("never builds auth for a request that doesn't use it", async () => {
    let built = 0;
    const server = createServer({
      routes: [{ path: "", route: api }],
      auth: (): Auth => {
        built = built + 1;
        return { origin: "", db: null };
      },
    });
    await server.request("/api/songs");
    expect(built).toBe(0);
  });

  it("says how to add auth when the app has none", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const server = createServer({
      routes: [{ path: "/who", route: whoBuilt }],
    });
    const response = await server.request("/api/who");
    expect(response.status).toBe(500);
    expect(String(log.mock.calls[0]?.[1])).toContain(
      "pass createServer({ auth: createAuth })",
    );
    log.mockRestore();
  });
});

describe("appendHeaders", () => {
  it("puts a library's cookies and headers on the route's response", async () => {
    const signer = new Hono().post("/", (c) => {
      const headers = new Headers();
      headers.append("set-cookie", "session=30-90; Path=/; HttpOnly");
      headers.append("set-cookie", "theme=dark; Path=/");
      headers.set("set-auth-token", "tick-tick");
      appendHeaders({ c, headers });
      return jsonFromResult({ c, result: success({ value: undefined }) });
    });
    const server = createServer({
      routes: [{ path: "/session", route: signer }],
    });
    const response = await server.request("/api/session", { method: "POST" });
    expect(response.headers.getSetCookie()).toEqual([
      "session=30-90; Path=/; HttpOnly",
      "theme=dark; Path=/",
    ]);
    expect(response.headers.get("set-auth-token")).toBe("tick-tick");
  });
});

describe("writes from other sites", () => {
  type PostInput = { headers: Record<string, string> };
  async function post(input: PostInput): Promise<Response> {
    return await app.request("http://superbia.example/api/songs", {
      method: "POST",
      headers: input.headers,
    });
  }

  it("turns away a browser's write from another site", async () => {
    const response = await post({
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { category: "forbidden" },
    });
  });

  it("turns away an older browser's write from another origin", async () => {
    const response = await post({
      headers: { origin: "https://elsewhere.example" },
    });
    expect(response.status).toBe(403);
  });

  it("lets the site's own pages write", async () => {
    const fresh = await post({ headers: { "sec-fetch-site": "same-origin" } });
    expect(fresh.status).toBe(200);
    const older = await post({
      headers: { origin: "http://superbia.example" },
    });
    expect(older.status).toBe(200);
  });

  it("lets apps and scripts write: they send no origin and no cookies", async () => {
    const response = await post({ headers: {} });
    expect(response.status).toBe(200);
  });

  it("lets anyone read", async () => {
    const response = await app.request("http://superbia.example/api/songs", {
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(response.status).toBe(200);
  });
});

describe("middleware", () => {
  it("runs the app's middleware after the context, before the routes", async () => {
    const seen: Array<unknown> = [];
    const server = createServer({
      routes: [{ path: "", route: api }],
      contextFromRequest: (): { context: { user: string } } => {
        return { context: { user: "jon" } };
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

describe("GET /api/socket", () => {
  // A Worker's execution context whose ctx.exports holds the realtime
  // objects; each person's object answers with its own name.
  type ExecutionWithObjectsInput = { opened: Array<string> };
  function executionWithObjects(
    input: ExecutionWithObjectsInput,
  ): ExecutionContext {
    const people = {
      getByName: (name: string): unknown => {
        return {
          fetch: (): Promise<Response> => {
            input.opened.push(name);
            return Promise.resolve(new Response(name));
          },
        };
      },
    };
    return {
      waitUntil: (): void => {},
      passThroughOnException: (): void => {},
      props: {},
      exports: { VhsPerson: people, VhsChannel: people },
    } as unknown as ExecutionContext;
  }

  const UPGRADE = { upgrade: "websocket" };
  const asJon = createServer({
    routes: [],
    contextFromRequest: () => {
      return { context: { user: { id: "jon" } } };
    },
  });

  it("opens the socket in the person's own object", async () => {
    const opened: Array<string> = [];
    const response = await asJon.request(
      "/api/socket",
      { headers: UPGRADE },
      {},
      executionWithObjects({ opened }),
    );
    expect(await response.text()).toBe("user:jon");
    expect(opened).toEqual(["user:jon"]);
  });

  it("answers badRequest to a plain GET", async () => {
    const response = await asJon.request("/api/socket");
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "expectedWebSocket" },
    });
  });

  it("turns away another site's page", async () => {
    const opened: Array<string> = [];
    const response = await asJon.request(
      "/api/socket",
      { headers: { ...UPGRADE, origin: "https://elsewhere.example" } },
      {},
      executionWithObjects({ opened }),
    );
    expect(response.status).toBe(403);
    expect(opened).toEqual([]);
  });

  it("is unavailable when the app doesn't export the objects", async () => {
    const response = await asJon.request("/api/socket", { headers: UPGRADE });
    expect(response.status).toBe(503);
  });
});
