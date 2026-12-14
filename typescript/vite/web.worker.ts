/// <reference types="vite/client" />
// The web Worker, the same in every app: it sees /api/* and paths with no file.
import { SAVED_CONTEXT_ID } from "../client/client.ts";
import { responseFromResult, resultFromResponse } from "../result/http.ts";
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

// The shell with who this is inside it, so a private page draws as the
// right person at once, with no guest flash. Asked of the API with this
// request's cookies; never cached, since it's this person's.
type ShellWithContextInput = {
  request: Request;
  api: Fetcher | undefined;
  shell: Response;
};
async function shellWithContext(
  input: ShellWithContextInput,
): Promise<Response> {
  if (input.api === undefined) {
    return input.shell;
  }
  const answer = await input.api.fetch(
    new Request(new URL("/api/context", input.request.url), {
      headers: input.request.headers,
    }),
  );
  const result = await resultFromResponse({ response: answer });
  if (!result.ok) {
    return input.shell; // the app asks again once it starts
  }
  const json = JSON.stringify(result.value).replace(/</g, "\\u003c");
  const script = `<script type="application/json" id="${SAVED_CONTEXT_ID}">${json}</script>`;
  const html = await input.shell.text();
  let withScript = script + html;
  if (html.includes("</head>")) {
    withScript = html.replace("</head>", `${script}</head>`);
  }
  const headers = new Headers(input.shell.headers);
  headers.delete("content-length");
  headers.set("cache-control", "private, no-store");
  for (const cookie of answer.headers.getSetCookie()) {
    headers.append("set-cookie", cookie); // a session the API just extended
  }
  return new Response(withScript, { status: input.shell.status, headers });
}

// A path with no file: the shell for an spa route, else 404.html with a 404.
type PageResponseInput = {
  request: Request;
  assets: Fetcher;
  api: Fetcher | undefined;
  isDev: boolean;
};
async function pageResponse(input: PageResponseInput): Promise<Response> {
  if (input.isDev) {
    const index = await responseFromBuiltFile({
      request: input.request,
      assets: input.assets,
      path: INDEX_PATH,
      status: 200,
    }); // nothing is built in dev, so Vue routes every path in the browser
    return await shellWithContext({
      request: input.request,
      api: input.api,
      shell: index,
    });
  }
  if (spaRoutes === undefined) {
    spaRoutes = loadSpaRoutes({
      request: input.request,
      assets: input.assets,
    });
  }
  const path = new URL(input.request.url).pathname;
  if (isSpaPath({ path, routes: await spaRoutes })) {
    const shell = await responseFromBuiltFile({
      request: input.request,
      assets: input.assets,
      path: SHELL_PATH,
      status: 200,
    });
    return await shellWithContext({
      request: input.request,
      api: input.api,
      shell,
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
      api: env.API,
      isDev: import.meta.env.DEV,
    });
  },
};
