/// <reference types="vite/client" />
// The web Worker, the same in every app: it sees /api/* and paths with no file.
import { responseFromResult } from "../result/http.ts";
import { failure } from "../result/result.ts";
import { isSpaPath } from "./shell.ts";

// Built files, asked for without ".html", the way Cloudflare serves them.
const SPA_ROUTES_PATH = "/_vhs/spa.json";
const SHELL_PATH = "/_vhs/shell";
const NOT_FOUND_PATH = "/404";
const INDEX_PATH = "/";

// What the Worker is given: the built files, and the API Worker if there is one.
type Fetcher = { fetch: (request: Request) => Promise<Response> };
type Env = {
  ASSETS: Fetcher;
  API?: Fetcher;
};

// The spa routes, read once per Worker instance.
let spaRoutes: Promise<Array<string>> | undefined = undefined;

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

// The spa routes the build listed, or none when the list is missing.
type LoadSpaRoutesInput = {
  request: Request;
  assets: Fetcher;
};
async function loadSpaRoutes(
  input: LoadSpaRoutesInput,
): Promise<Array<string>> {
  const response = await input.assets.fetch(
    new Request(new URL(SPA_ROUTES_PATH, input.request.url)),
  );
  if (!response.ok) {
    return [];
  }
  return (await response.json()) as Array<string>;
}

// One built file, sent with the status we choose.
type ResponseFromBuiltFileInput = {
  request: Request;
  assets: Fetcher;
  path: string;
  status: number;
};
async function responseFromBuiltFile(
  input: ResponseFromBuiltFileInput,
): Promise<Response> {
  const response = await input.assets.fetch(
    new Request(new URL(input.path, input.request.url)),
  );
  return new Response(response.body, {
    status: input.status,
    headers: response.headers,
  });
}

// A path with no file: the shell for an spa route, else 404.html with a 404.
type PageResponseInput = {
  request: Request;
  assets: Fetcher;
  isDev: boolean;
};
async function pageResponse(input: PageResponseInput): Promise<Response> {
  if (input.isDev) {
    return await responseFromBuiltFile({
      request: input.request,
      assets: input.assets,
      path: INDEX_PATH,
      status: 200,
    }); // nothing is built in dev, so Vue routes every path in the browser
  }
  if (spaRoutes === undefined) {
    spaRoutes = loadSpaRoutes({
      request: input.request,
      assets: input.assets,
    });
  }
  const path = new URL(input.request.url).pathname;
  if (isSpaPath({ path, routes: await spaRoutes })) {
    return await responseFromBuiltFile({
      request: input.request,
      assets: input.assets,
      path: SHELL_PATH,
      status: 200,
    });
  }
  return await responseFromBuiltFile({
    request: input.request,
    assets: input.assets,
    path: NOT_FOUND_PATH,
    status: 404,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) {
      return await apiResponse({ request, env });
    }
    return await pageResponse({
      request,
      assets: env.ASSETS,
      isDev: import.meta.env.DEV,
    });
  },
};
