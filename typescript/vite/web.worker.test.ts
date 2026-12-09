import { describe, expect, it } from "vite-plus/test";
import worker from "./web.worker.ts";

// Stand-ins for the web Worker's bindings: the built files and the API Worker.
const FILES: Record<string, string> = {
  "/_vhs/spa.json": JSON.stringify(["/rehearsal", "/room/:id"]),
  "/_vhs/shell": '<div id="app"></div>',
  "/404": "<h1>Not found</h1>",
};
const ASSETS = {
  fetch: async (request: Request): Promise<Response> => {
    const body = FILES[new URL(request.url).pathname];
    if (body === undefined) {
      return new Response("missing", { status: 404 });
    }
    return new Response(body, { headers: { "content-type": "text/html" } });
  },
};
const API = {
  fetch: async (request: Request): Promise<Response> => {
    return Response.json({ ok: true, value: new URL(request.url).pathname });
  },
};

type RequestInput = {
  path: string;
  withApi?: boolean;
};
async function request(input: RequestInput): Promise<Response> {
  let env: { ASSETS: typeof ASSETS; API?: typeof API } = { ASSETS, API };
  if (input.withApi === false) {
    env = { ASSETS };
  }
  return await worker.fetch(
    new Request("https://superbia.example" + input.path),
    env,
  );
}

describe("the web Worker", () => {
  it("passes /api/* to the API Worker", async () => {
    const response = await request({ path: "/api/songs" });
    expect(await response.json()).toEqual({ ok: true, value: "/api/songs" });
  });

  it("answers /api/* with notFound when there's no API Worker", async () => {
    const response = await request({ path: "/api/songs", withApi: false });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: { category: "notFound", code: "noApi" },
    });
  });

  // The fallback, for a path with no file. To write next.
  it.todo("serves the shell for a dynamic spa route, like /room/42");
  it.todo("serves 404.html with a 404 for any other path");
  it.todo("serves the shell for any path in dev, where nothing is built");
});
