import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { SsrManifest } from "../vue/html.ts";
import type { RenderMode } from "../vue/render.ts";
import {
  llmsTxt,
  markdownFile,
  markdownFromHtml,
  type LlmsPage,
} from "./llms.ts";
import { isDynamic, type Plan } from "./prerender.ts";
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

// What renders pages: VHS's prerender Worker, running in workerd while the
// build runs. plan lists the pages; render turns one into HTML.
type RenderPageInput = {
  url: string;
  template: string;
  manifest: SsrManifest;
};
type Renderer = {
  plan: (input: { render: RenderMode }) => Promise<Plan>;
  render: (input: RenderPageInput) => Promise<string>;
};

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

// After Vite's builds: write every page and its Markdown copy, the shells,
// and the site files.
type PrerenderInput = {
  outDir: string;
  renderer: Renderer;
  origin: string;
  render: RenderMode;
  warn: (message: string) => void;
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

  const plan = await input.renderer.plan({ render: input.render });
  const pages = plan.pages;
  const readable: Array<LlmsPage> = []; // pages with a .md copy, for llms.txt
  for (const path of pages) {
    const html = await input.renderer.render({
      url: path,
      template,
      manifest,
    });
    await writeOutput({
      outDir: input.outDir,
      file: fileForPath({ path }),
      contents: html,
    });
    if (!isIndexable({ path })) {
      continue;
    }
    const page = markdownFromHtml({ html, origin: input.origin });
    if (page === undefined) {
      input.warn(
        `${path} has no <main>, so it gets no .md copy. Put the page's content in <main>.`,
      );
      continue;
    }
    await writeOutput({
      outDir: input.outDir,
      file: markdownFile({ path }),
      contents: page.markdown,
    });
    readable.push({ ...page, path });
  }

  // Static spa pages get the shell as a file; the Worker matches the rest.
  const spa = plan.spa;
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

  const home = readable.find((page: LlmsPage): boolean => {
    return page.path === "/";
  });
  await writeOutput({
    outDir: input.outDir,
    file: "llms.txt",
    contents: llmsTxt({ origin: input.origin, home, pages: readable }),
  });

  return { pages, shells };
}

export {
  fileForPath,
  prerender,
  SHELL_FILE,
  SPA_ROUTES_FILE,
  type Renderer,
  type RenderPageInput,
};
