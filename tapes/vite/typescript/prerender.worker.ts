// The prerender Worker: VHS's, never deployed. At build time, inside workerd,
// it lists the pages to build and renders each one with the app's own code.
// The build sends the requests; see buildPages in build.ts.
import entry from "virtual:vhs/entry";
import type { SsrManifest } from "../../vue/typescript/html.ts";
import type { RenderMode } from "../../vue/typescript/render.ts";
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

export default {
  async fetch(request: Request): Promise<Response> {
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
