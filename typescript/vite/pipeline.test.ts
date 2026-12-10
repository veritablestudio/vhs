import { spawn, type ChildProcess, execFileSync } from "node:child_process";
import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

// The whole pipeline, on the example apps: `vp build` (pages prerendered by
// the prerender Worker in workerd), then `vp preview`, which runs the built
// Workers in workerd, Cloudflare's runtime. superbia has both sides;
// web-only and api-only keep each side working alone.
const EXAMPLE = join(import.meta.dirname, "../../example");
const APP = join(EXAMPLE, "superbia");
const OUTPUT = join(APP, ".cloudflare/output/v1/workers");
const CLIENT = join(OUTPUT, "default/assets");
const PORT = 4890;
const ORIGIN = `http://localhost:${PORT}`;

// The test runner sets NODE_ENV=test (Vite would build in dev mode) and
// VITEST (vhs() would set up tests, not Workers). A real build has neither.
const env: Record<string, string | undefined> = {};
for (const [name, value] of Object.entries(process.env)) {
  if (name === "NODE_ENV" || name.startsWith("VITEST")) {
    continue;
  }
  env[name] = value;
}

let preview: ChildProcess | undefined = undefined;

// Waits until a preview server answers, or gives up after a while.
type WaitForPreviewInput = { origin: string };
async function waitForPreview(input: WaitForPreviewInput): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      await fetch(input.origin);
      return;
    } catch {
      await new Promise((resolve): void => {
        setTimeout(resolve, 250);
      });
    }
  }
  throw new Error("vp preview didn't start.");
}

// Builds an example, then serves it with `vp preview` on a port.
type StartExampleInput = {
  app: string;
  port: number;
};
async function startExample(input: StartExampleInput): Promise<ChildProcess> {
  execFileSync("pnpm", ["vp", "build"], {
    cwd: input.app,
    stdio: "pipe", // a failed build's output lands in the test's error
    env,
  });
  const server = spawn(
    "pnpm",
    ["vp", "preview", "--port", String(input.port), "--strictPort"],
    { cwd: input.app, stdio: "ignore", detached: true, env },
  );
  await waitForPreview({ origin: `http://localhost:${input.port}` });
  return server;
}

// Stops a preview: it runs under pnpm, so end the whole group.
type StopExampleInput = { server: ChildProcess | undefined };
function stopExample(input: StopExampleInput): void {
  if (input.server?.pid !== undefined) {
    process.kill(-input.server.pid);
  }
}

type FileInput = { file: string };
async function builtFile(input: FileInput): Promise<string> {
  return await readFile(join(CLIENT, input.file), "utf8");
}

async function exists(input: FileInput): Promise<boolean> {
  try {
    await access(join(CLIENT, input.file));
    return true;
  } catch {
    return false;
  }
}

beforeAll(async (): Promise<void> => {
  preview = await startExample({ app: APP, port: PORT });
}, 120_000);

afterAll((): void => {
  stopExample({ server: preview });
});

describe("vp build", () => {
  it("prerenders a domain's pages under its folder's URL", async () => {
    const song = await builtFile({ file: "song.html" });
    expect(song).toContain("<title>Songs · Superbia</title>");
    expect(song).toContain(
      '<link rel="canonical" href="https://superbia.example/song">',
    );
  });

  it("prerenders UI SDK parts, styled by Tailwind", async () => {
    const song = await builtFile({ file: "song.html" });
    expect(song).toContain('data-slot="button"');
    expect(song).toContain('data-slot="select-trigger"');
  });

  it("prerenders each path a dynamic ssg page lists", async () => {
    const sunday = await builtFile({ file: "song/sunday.html" });
    expect(sunday).toContain("<title>Sunday · Superbia</title>");
    expect(sunday).toContain("The diner on a Sunday morning.");
    expect(await exists({ file: "song/louder-than-words.html" })).toBe(true);
  });

  it("writes the shell for static spa pages", async () => {
    const rehearsal = await builtFile({ file: "rehearsal.html" });
    expect(rehearsal).toMatch(/<div id="app"><\/div>/);
  });

  it("lists every spa route for the web Worker", async () => {
    const spa = await builtFile({ file: "_vhs/spa.json" });
    expect(JSON.parse(spa)).toEqual(["/rehearsal", "/room/:id"]);
  });

  it("adds the app's script to index.html", async () => {
    const home = await builtFile({ file: "index.html" });
    expect(home).toMatch(/<script type="module"[^>]*src="\/assets\//);
  });

  it("writes 404.html, the sitemap and robots.txt", async () => {
    expect(await builtFile({ file: "404.html" })).toContain("Not found");
    const sitemap = await builtFile({ file: "sitemap.xml" });
    expect(sitemap).toContain("https://superbia.example/song/boho-days");
    expect(sitemap).not.toContain("/404");
    expect(sitemap).not.toContain("/rehearsal");
    expect(await builtFile({ file: "robots.txt" })).toContain("Sitemap:");
  });

  it("builds a .md page like any page, its frontmatter as SEO tags", async () => {
    const about = await builtFile({ file: "about.html" });
    expect(about).toContain("<title>About · Superbia</title>");
    expect(about).toContain(
      '<meta name="description" content="How Superbia is made, written as Markdown.">',
    );
    expect(about).toContain(
      '<main><div class="comark-content"><h1 id="about-superbia">About Superbia</h1>',
    );
    expect(about).toContain('<a href="/song/sunday"'); // a RouterLink, built
    expect(about).toContain('class="shiki'); // code highlighted at build
  });

  it("loads a page's data from the API while building it, and saves it", async () => {
    const song = await builtFile({ file: "song.html" });
    expect(song).toContain(
      '<a href="/song/sunday" class="text-primary">Sunday</a>',
    );
    expect(song).not.toContain("Loading the songs");
    expect(song).toContain(
      '<script type="application/json" id="vhs-data">{"song.list":{"ok":true,',
    );
    const rehearsal = await builtFile({ file: "rehearsal.html" });
    expect(rehearsal).not.toContain("vhs-data"); // spa: nothing is built
  });

  it("writes every ssg page's <main> as Markdown, and llms.txt", async () => {
    const about = await builtFile({ file: "about.md" });
    expect(about).toContain('title: "About"');
    expect(about).toContain("# About Superbia");
    expect(about).toContain("```ts");
    const song = await builtFile({ file: "song.md" });
    expect(song).toContain("# Songs");
    expect(song).toContain("2. [Sunday](https://superbia.example/song/sunday)");
    expect(song).not.toContain("Reload the songs"); // a button, not content
    expect(song).not.toContain("Opening number"); // data-no-md
    expect(await exists({ file: "404.md" })).toBe(false);
    expect(await exists({ file: "rehearsal.md" })).toBe(false); // spa
    const llms = await builtFile({ file: "llms.txt" });
    expect(llms).toContain("# Superbia");
    expect(llms).toContain(
      "- [About](https://superbia.example/about.md): How Superbia is made, written as Markdown.",
    );
  });

  it("ships no build leftovers", async () => {
    expect(await exists({ file: ".vite/ssr-manifest.json" })).toBe(false);
  });

  it("builds the web Worker and the API Worker", async () => {
    const web = await readFile(
      join(OUTPUT, "default/worker.config.json"),
      "utf8",
    );
    expect(web).toContain('"name":"superbia-web"');
    expect(web).toContain('"worker":"superbia-api"');
    await access(join(OUTPUT, "superbia-api/worker.config.json"));
  });

  it("writes each domain's Swift, since the app has a Package.swift", async () => {
    const song = join(APP, "src/domain/song");
    const client = await readFile(join(song, "song.client.swift"), "utf8");
    expect(client).toContain(
      "func read(slug: String) async -> Result<Song, AppError> {",
    );
    expect(client).toContain("let song = SongClient()");
    expect(client).toContain("struct Song: Codable, Equatable, Sendable {");
    await expect(access(join(song, "song.schema.swift"))).rejects.toThrow();
  });
});

describe("the Worker", () => {
  type CaseInput = {
    path: string;
    status: number;
    contains: string;
  };
  const cases: Array<CaseInput> = [
    { path: "/", status: 200, contains: "Home · Superbia" },
    { path: "/song", status: 200, contains: "Songs · Superbia" },
    { path: "/song/sunday", status: 200, contains: "Sunday · Superbia" },
    { path: "/rehearsal", status: 200, contains: '<div id="app"></div>' },
    { path: "/room/42", status: 200, contains: '<div id="app"></div>' },
    { path: "/about.md", status: 200, contains: "# About Superbia" },
    { path: "/llms.txt", status: 200, contains: "## Pages" },
    { path: "/api/song", status: 200, contains: '"Louder Than Words"' },
    { path: "/api/song/sunday", status: 200, contains: '"Sunday"' },
    { path: "/api/song/rent", status: 404, contains: '"songNotFound"' },
    { path: "/api/context", status: 200, contains: '"value":{"user":null}' },
    { path: "/api/nope", status: 404, contains: '"noSuchRoute"' },
    { path: "/song/rent", status: 404, contains: "Not found" },
  ];

  it.each(cases)("answers $path with $status", async (input: CaseInput) => {
    const response = await fetch(ORIGIN + input.path);
    expect(response.status).toBe(input.status);
    expect(await response.text()).toContain(input.contains);
  });
});

describe("a web app alone (example/web-only)", () => {
  const origin = "http://localhost:4891";
  let server: ChildProcess | undefined = undefined;

  beforeAll(async (): Promise<void> => {
    server = await startExample({
      app: join(EXAMPLE, "web-only"),
      port: 4891,
    });
  }, 120_000);

  afterAll((): void => {
    stopExample({ server });
  });

  it("serves its prerendered home page", async () => {
    const response = await fetch(origin + "/");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Home · Boho Days");
  });

  it("answers /api/* with notFound: there's no API", async () => {
    const response = await fetch(origin + "/api/hello");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('"noApi"');
  });
});

describe("VHS's docs (docs/)", () => {
  const origin = "http://localhost:4894";
  let server: ChildProcess | undefined = undefined;

  beforeAll(async (): Promise<void> => {
    server = await startExample({
      app: join(import.meta.dirname, "../../docs"),
      port: 4894,
    });
  }, 120_000);

  afterAll((): void => {
    stopExample({ server });
  });

  it("serves the home page", async () => {
    const response = await fetch(origin + "/");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Vue, Hono and Swift on Cloudflare · VHS");
    // A Button with `to` is a real link, so it opens in a new tab and works
    // before the page's JavaScript loads.
    expect(html).toMatch(
      /<a [^>]*href="\/doc\/start"[^>]*>(<!--\[-->)?Get started/,
    );
  });

  it("builds each doc with the sidebar and the next doc", async () => {
    const response = await fetch(origin + "/doc/start");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Get started · VHS");
    expect(html).toContain('href="/doc/status"'); // the sidebar, and Next
    expect(html).toContain("Next");
  });

  it("writes each doc's Markdown copy, without the page's chrome", async () => {
    const response = await fetch(origin + "/doc/start.md");
    expect(response.status).toBe(200);
    const markdown = await response.text();
    expect(markdown).toContain("pnpm vp dev");
    expect(markdown).not.toContain("Previous");
  });

  it("answers an unknown page with the 404", async () => {
    const response = await fetch(origin + "/doc/missing");
    expect(response.status).toBe(404);
  });
});

describe("an API alone (example/api-only)", () => {
  const origin = "http://localhost:4892";
  let server: ChildProcess | undefined = undefined;

  beforeAll(async (): Promise<void> => {
    server = await startExample({
      app: join(EXAMPLE, "api-only"),
      port: 4892,
    });
  }, 120_000);

  afterAll((): void => {
    stopExample({ server });
  });

  it("serves its routes", async () => {
    const response = await fetch(origin + "/api/hello");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      value: "No day but today",
    });
  });

  it("answers any other path with a notFound Result", async () => {
    const response = await fetch(origin + "/");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('"noSuchRoute"');
  });
});

describe("vp dev, while a domain is added (example/superbia)", () => {
  const origin = "http://localhost:4893";
  const domain = join(APP, "src/domain/encore");
  let server: ChildProcess | undefined = undefined;
  let printed = ""; // what vp dev printed, shown when a check fails

  // The module vue-router serves in dev: the list of every page.
  async function pagesModule(): Promise<string> {
    const response = await fetch(origin + "/@id/__x00__vue-router/auto-routes");
    return await response.text();
  }

  // Asks until a check passes, since the dev server picks changes up soon after.
  type EventuallyInput = { check: () => Promise<boolean> };
  async function eventually(input: EventuallyInput): Promise<boolean> {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      if (await input.check()) {
        return true;
      }
      await new Promise((resolve): void => {
        setTimeout(resolve, 250);
      });
    }
    return false;
  }

  beforeAll(async (): Promise<void> => {
    // vue-router stops watching pages when CI is set, since nothing edits
    // files there. This test does, so it runs dev the way a laptop would.
    server = spawn("pnpm", ["vp", "dev", "--port", "4893", "--strictPort"], {
      cwd: APP,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
      env: { ...env, CI: undefined },
    });
    for (const stream of [server.stdout, server.stderr]) {
      stream?.on("data", (chunk: Buffer): void => {
        printed += chunk.toString();
      });
    }
    await waitForPreview({ origin });
  }, 120_000);

  afterAll(async (): Promise<void> => {
    stopExample({ server });
    await rm(domain, { recursive: true, force: true });
  });

  it("serves a new domain's page and routes without restarting", async () => {
    const before = await fetch(origin + "/api/encore");
    expect(before.status, printed).toBe(404);

    await mkdir(join(domain, "page"), { recursive: true });
    await writeFile(
      join(domain, "page/index.vue"),
      "<template><h1>Encore</h1></template>\n",
    );
    await writeFile(
      join(domain, "encore.route.ts"),
      [
        'import { jsonFromResult } from "@veritable/vhs/hono";',
        'import { success } from "@veritable/vhs";',
        'import { Hono } from "hono";',
        'export default new Hono().get("/", (c) => {',
        '  return jsonFromResult({ c, result: success({ value: "One more" }) });',
        "});",
        "",
      ].join("\n"),
    );

    const answers = await eventually({
      check: async (): Promise<boolean> => {
        const response = await fetch(origin + "/api/encore");
        return response.status === 200;
      },
    });
    expect(answers, printed).toBe(true);
    const listed = await eventually({
      check: async (): Promise<boolean> => {
        return (await pagesModule()).includes("/encore");
      },
    });
    expect(listed, printed).toBe(true);

    const wroteClient = await eventually({
      check: async (): Promise<boolean> => {
        try {
          await access(join(domain, "encore.client.ts"));
          return true;
        } catch {
          return false;
        }
      },
    });
    expect(wroteClient, printed).toBe(true);
    const client = await readFile(join(domain, "encore.client.ts"), "utf8");
    expect(client).toContain("const encore = { list };");

    await rm(domain, { recursive: true, force: true });
    const gone = await eventually({
      check: async (): Promise<boolean> => {
        const response = await fetch(origin + "/api/encore");
        return response.status === 404;
      },
    });
    expect(gone).toBe(true);
    const unlisted = await eventually({
      check: async (): Promise<boolean> => {
        const types = await readFile(join(APP, "src/app/route.d.ts"), "utf8");
        return (
          !(await pagesModule()).includes("/encore") &&
          !types.includes("/encore")
        ); // route.d.ts is committed, so it must end as it began
      },
    });
    expect(unlisted).toBe(true);
  }, 60_000);
});
