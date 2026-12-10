// The prerender Worker: VHS's, never deployed. At build time, inside workerd,
// it lists the pages to build and renders each one with the app's own code.
// The build sends the requests; see buildPages in build.ts.
import entry from "virtual:vhs/entry";
import { configure } from "../client/client.ts";
import type { SsrManifest } from "../vue/html.ts";
import type { RenderMode } from "../vue/render.ts";
import {
  pathsToPrerender,
  PLAN_PATH,
  RENDER_PATH,
  spaRoutes,
  type Plan,
} from "./prerender.ts";

// What the build sends: the default render mode, or one page to render.
type PlanRequest = { render: RenderMode };
type RenderRequest = {
  url: string;
  template: string;
  manifest: SsrManifest;
};

// Every ssg path to build (a page's meta.paths runs here, in workerd), and
// every spa route.
type PlanResponseInput = { request: PlanRequest };
async function planResponse(input: PlanResponseInput): Promise<Response> {
  const plan: Plan = {
    pages: await pathsToPrerender({
      routes: entry.routes,
      render: input.request.render,
    }),
    spa: spaRoutes({ routes: entry.routes, render: input.request.render }),
  };
  return Response.json(plan);
}

// One page as HTML: the app's code runs, its data loads, Vue writes it out.
type RenderResponseInput = { request: RenderRequest };
async function renderResponse(input: RenderResponseInput): Promise<Response> {
  const html = await entry.render(input.request);
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

// What the Worker is given: the API Worker, when the app has one.
type Fetcher = { fetch: (request: Request) => Promise<Response> };
type Env = { API?: Fetcher };

// Sends the app's requests (song.list()) to the API Worker, so a page can
// load its data while it's built. Without this they'd go to "/api/song",
// which has no site to go to here.
type ReachApiInput = {
  request: Request;
  env: Env;
};
function reachApi(input: ReachApiInput): void {
  const api = input.env.API;
  if (api === undefined) {
    return;
  }
  configure({
    baseUrl: new URL(input.request.url).origin,
    fetch: async (url, init): Promise<Response> => {
      return await api.fetch(new Request(url, init));
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    reachApi({ request, env });
    const path = new URL(request.url).pathname;
    if (path === PLAN_PATH) {
      return await planResponse({
        request: (await request.json()) as PlanRequest,
      });
    }
    if (path === RENDER_PATH) {
      return await renderResponse({
        request: (await request.json()) as RenderRequest,
      });
    }
    return new Response("Not found", { status: 404 });
  },
};
