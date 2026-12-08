import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { success } from "../../result/typescript/index.ts";
import { createServer, jsonFromResult } from "./server.ts";

// A stand-in for Cloudflare's ASSETS binding: a few built files.
const FILES: Record<string, string> = {
  "/_vhs/spa.json": JSON.stringify(["/rehearsal", "/room/:id"]),
  "/_vhs/shell": '<div id="app"></div>',
  "/404": "<h1>Not found</h1>",
  "/": "<h1>Dev index</h1>",
};
const ASSETS = {
  fetch: async (request: Request | string): Promise<Response> => {
    let url = request;
    if (typeof url !== "string") {
      url = url.url;
    }
    const path = new URL(url).pathname;
    const body = FILES[path];
    if (body === undefined) {
      return new Response("missing", { status: 404 });
    }
    return new Response(body, { headers: { "content-type": "text/html" } });
  },
};

const api = new Hono()
  .get("/songs", (context) => {
    return jsonFromResult({
      context,
      result: success({ value: ["30/90", "Sunday"] }),
    });
  })
  .get("/broken", () => {
    throw new Error("the diner burned down");
  })
  .get("/locked", () => {
    throw new HTTPException(403, { message: "Members only." });
  });
const app = createServer({ api });

type RequestInput = { path: string };
async function request(input: RequestInput): Promise<Response> {
  return await app.request(input.path, {}, { ASSETS });
}

describe("createServer", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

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
      (context) => {
        return jsonFromResult({
          context,
          result: success({ value: context.env.GREETING }),
        });
      },
    );
    const response = await createServer({ api: greeter }).request(
      "/api/hello",
      {},
      { ASSETS, GREETING: "Louder than words" },
    );
    expect(await response.json()).toEqual({
      ok: true,
      value: "Louder than words",
    });
  });

  it("adds a request id to every response", async () => {
    const response = await request({ path: "/api/songs" });
    expect(response.headers.get("x-request-id")).toBeTruthy();
  });

  it("serves the index page for any page in dev", async () => {
    const response = await request({ path: "/songs/rent" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<h1>Dev index</h1>");
  });

  it("serves the shell for a dynamic spa route", async () => {
    vi.stubEnv("DEV", false);
    const response = await request({ path: "/room/42" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('<div id="app"></div>');
  });

  it("serves 404.html for any other path", async () => {
    vi.stubEnv("DEV", false);
    const response = await request({ path: "/songs/rent" });
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("<h1>Not found</h1>");
  });
});
