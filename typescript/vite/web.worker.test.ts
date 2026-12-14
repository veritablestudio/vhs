import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import worker from "./web.worker.ts";

// Stand-ins for the web Worker's bindings: the built files and the API Worker.
const FILES: Record<string, string> = {
  "/_vhs/spa.json": JSON.stringify(["/rehearsal", "/room/:id"]),
  "/_vhs/shell": '<div id="app"></div>',
  "/404": "<h1>Not found</h1>",
  "/": "<h1>Dev index</h1>",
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
  afterEach(() => {
    vi.unstubAllEnvs();
  });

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

  it("serves the shell for a dynamic spa route, like /room/42, with who this is", async () => {
    vi.stubEnv("DEV", false);
    const response = await request({ path: "/room/42" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      '<script type="application/json" id="vhs-context">"/api/context"</script><div id="app"></div>',
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("serves the plain shell when there's no API to ask", async () => {
    vi.stubEnv("DEV", false);
    const response = await request({ path: "/room/42", withApi: false });
    expect(await response.text()).toBe('<div id="app"></div>');
  });

  it("serves 404.html with a 404 for any other path", async () => {
    vi.stubEnv("DEV", false);
    const response = await request({ path: "/songs/rent" });
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("<h1>Not found</h1>");
  });

  it("serves the index page for any path in dev, with who this is", async () => {
    const response = await request({ path: "/songs/rent" });
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      '<script type="application/json" id="vhs-context">"/api/context"</script><h1>Dev index</h1>',
    );
  });
});
