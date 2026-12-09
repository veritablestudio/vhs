// The web Worker: VHS's, the same in every app. Cloudflare serves a built
// file before this runs, so it only sees /api/* and paths with no file.
import { failure } from "../../result/typescript/result.ts";
import { responseFromResult } from "../../result/typescript/http.ts";

// What the Worker is given: the built files, and the API Worker if there is one.
type Fetcher = { fetch: (request: Request) => Promise<Response> };
type Env = {
  ASSETS: Fetcher;
  API?: Fetcher;
};

// /api/* goes to the API Worker; a web-only app has none.
type ApiResponseInput = {
  request: Request;
  env: Env;
};
async function apiResponse(input: ApiResponseInput): Promise<Response> {
  if (input.env.API === undefined) {
    return responseFromResult({
      result: failure({ category: "notFound", code: "noApi" }),
    });
  }
  return await input.env.API.fetch(input.request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) {
      return await apiResponse({ request, env });
    }
    // A path with no file. Next: the spa shell when it matches an spa route,
    // else 404.html with a real 404. Until then, Cloudflare's own answer.
    return await env.ASSETS.fetch(request);
  },
};
