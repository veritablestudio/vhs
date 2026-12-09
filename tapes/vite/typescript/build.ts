import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { WebEntry } from "../../vue/typescript/app.ts";
import type { SsrManifest } from "../../vue/typescript/html.ts";
import {
  isDynamic,
  pathsToPrerender,
  spaRoutes,
  type RenderMode,
} from "./prerender.ts";
import { robotsTxt, sitemapXml } from "./sitemap.ts";

// Where the list of spa routes goes, for the Worker to match against.
const SPA_ROUTES_FILE = "_vhs/spa.json";

// index.html with an empty app, for dynamic spa routes (index.html is home).
const SHELL_FILE = "_vhs/shell.html";

// Flat files keep URLs clean: "/songs/sunday" is songs/sunday.html.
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

// 404.html is built for Cloudflare, but isn't a page for search engines.
type IsIndexableInput = { path: string };
function isIndexable(input: IsIndexableInput): boolean {
  return input.path !== "/404";
}

// src/main.ts's default export from the server build, checked.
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

// After Vite's two builds: write every page, the shells, and the site files.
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
  const manifestFile = join(input.outDir, ".vite/ssr-manifest.json");
  const manifest = JSON.parse(
    await readFile(manifestFile, "utf8"),
  ) as SsrManifest;
  await rm(manifestFile); // only the prerender needs it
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

  // Static spa pages get the shell as a file; the Worker matches the rest.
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
