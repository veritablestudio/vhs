import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { WebEntry } from "./app.ts";
import type { SsrManifest } from "./html.ts";
import {
  isDynamic,
  pathsToPrerender,
  spaRoutes,
  type RenderMode,
} from "./prerender.ts";
import { robotsTxt, sitemapXml } from "./sitemap.ts";

// Where the list of spa routes goes, for the Worker to match against.
const SPA_ROUTES_FILE = "_vhs/spa.json";

// The shell: index.html with an empty app, which the Worker serves for
// dynamic spa routes (index.html itself becomes the prerendered home).
const SHELL_FILE = "_vhs/shell.html";

// The file a page is written to. Flat files keep URLs clean on Cloudflare:
// "/songs/sunday" is served from songs/sunday.html, with no trailing slash
// and no ".html" in the address.
type FileForPathInput = { path: string };
function fileForPath(input: FileForPathInput): string {
  let path = input.path;
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  if (path === "/") {
    return "index.html";
  }
  return `${path.slice(1)}.html`;
}

// The 404 page is built (Cloudflare serves 404.html for unknown URLs) but
// isn't a page for search engines.
type IsIndexableInput = { path: string };
function isIndexable(input: IsIndexableInput): boolean {
  return input.path !== "/404";
}

// The app's entry from the server build: src/main.ts's default export.
// Throws a clear error when main.ts doesn't export createApp's result.
type LoadEntryInput = { serverEntry: string };
async function loadEntry(input: LoadEntryInput): Promise<WebEntry> {
  const module: unknown = await import(pathToFileURL(input.serverEntry).href);
  if (typeof module !== "object" || module === null) {
    throw new Error("Couldn't load the app's entry from the server build.");
  }
  if (!("default" in module)) {
    throw new Error("src/main.ts must end with: export default createApp(...)");
  }
  const entry = module.default;
  if (typeof entry !== "object" || entry === null || !("render" in entry)) {
    throw new Error("src/main.ts must end with: export default createApp(...)");
  }
  return entry as WebEntry;
}

// Writes one file under the output folder, making folders as needed.
type WriteOutputInput = {
  outDir: string;
  file: string;
  contents: string;
};
async function writeOutput(input: WriteOutputInput): Promise<void> {
  const target = join(input.outDir, input.file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, input.contents);
}

// After Vite has built the browser bundle (into outDir, with index.html as
// the template) and the server bundle (serverEntry), turn every ssg page
// into HTML, give static spa pages the shell, and write the site files.
type PrerenderInput = {
  outDir: string;
  serverEntry: string;
  origin: string;
  render: RenderMode;
};
type PrerenderResult = {
  pages: Array<string>;
  shells: Array<string>;
};
async function prerender(input: PrerenderInput): Promise<PrerenderResult> {
  const template = await readFile(join(input.outDir, "index.html"), "utf8");
  // Vite's SSR manifest is only for the prerender, so it isn't shipped.
  const manifestFile = join(input.outDir, ".vite/ssr-manifest.json");
  const manifest = JSON.parse(
    await readFile(manifestFile, "utf8"),
  ) as SsrManifest;
  await rm(manifestFile);
  const entry = await loadEntry({ serverEntry: input.serverEntry });

  const pages = await pathsToPrerender({
    routes: entry.routes,
    render: input.render,
  });
  for (const path of pages) {
    const html = await entry.render({ url: path, template, manifest });
    await writeOutput({
      outDir: input.outDir,
      file: fileForPath({ path }),
      contents: html,
    });
  }

  // spa pages: static ones get the shell as their own file; every one is
  // listed so the Worker can serve the shell for dynamic ones.
  const spa = spaRoutes({ routes: entry.routes, render: input.render });
  const shells: Array<string> = [];
  for (const route of spa) {
    if (isDynamic({ path: route })) {
      continue;
    }
    shells.push(route);
    await writeOutput({
      outDir: input.outDir,
      file: fileForPath({ path: route }),
      contents: template,
    });
  }
  await writeOutput({
    outDir: input.outDir,
    file: SPA_ROUTES_FILE,
    contents: JSON.stringify(spa),
  });
  await writeOutput({
    outDir: input.outDir,
    file: SHELL_FILE,
    contents: template,
  });

  const indexable = pages.filter((path: string): boolean => {
    return isIndexable({ path });
  });
  await writeOutput({
    outDir: input.outDir,
    file: "sitemap.xml",
    contents: sitemapXml({ siteUrl: input.origin, paths: indexable }),
  });
  await writeOutput({
    outDir: input.outDir,
    file: "robots.txt",
    contents: robotsTxt({ siteUrl: input.origin }),
  });

  return { pages, shells };
}

export { fileForPath, prerender, SHELL_FILE, SPA_ROUTES_FILE };
