import { isSpaPath } from "../../web/typescript/shell.ts";

// Cloudflare's binding to the site's built files. Only fetch is needed.
type Assets = { fetch: (request: Request | string) => Promise<Response> };

// Written by the web tape's build (see web/typescript/build.ts). Asked for
// without ".html": Cloudflare redirects .html paths to clean URLs.
const SPA_ROUTES_PATH = "/_vhs/spa.json";
const SHELL_PATH = "/_vhs/shell";
const NOT_FOUND_PATH = "/404";

// The spa routes, read once per Worker instance.
let spaRoutes: Promise<Array<string>> | undefined = undefined;

// The list of spa routes from the build, or none when it's missing.
type LoadSpaRoutesInput = {
  url: string;
  assets: Assets;
};
async function loadSpaRoutes(
  input: LoadSpaRoutesInput,
): Promise<Array<string>> {
  const response = await input.assets.fetch(
    new URL(SPA_ROUTES_PATH, input.url).href,
  );
  if (!response.ok) {
    return [];
  }
  return (await response.json()) as Array<string>;
}

// One built file, as a response with the given status.
type AssetResponseInput = {
  url: string;
  assets: Assets;
  path: string;
  status: number;
};
async function assetResponse(input: AssetResponseInput): Promise<Response> {
  const response = await input.assets.fetch(
    new URL(input.path, input.url).href,
  );
  return new Response(response.body, {
    status: input.status,
    headers: response.headers,
  });
}

// The page for a path no built file covers: the shell for an spa route
// (the browser renders it), else 404.html with a 404. In dev, every page
// renders in the browser, and Vite serves index.html as the shell.
type PageResponseInput = {
  url: string;
  assets: Assets;
  isDev: boolean;
};
async function pageResponse(input: PageResponseInput): Promise<Response> {
  if (input.isDev) {
    return await assetResponse({
      url: input.url,
      assets: input.assets,
      path: "/",
      status: 200,
    });
  }
  if (spaRoutes === undefined) {
    spaRoutes = loadSpaRoutes({ url: input.url, assets: input.assets });
  }
  const routes = await spaRoutes;
  const path = new URL(input.url).pathname;
  if (isSpaPath({ path, routes })) {
    return await assetResponse({
      url: input.url,
      assets: input.assets,
      path: SHELL_PATH,
      status: 200,
    });
  }
  return await assetResponse({
    url: input.url,
    assets: input.assets,
    path: NOT_FOUND_PATH,
    status: 404,
  });
}

export { pageResponse, type Assets };
