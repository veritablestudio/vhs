import { spawn, type ChildProcess, execFileSync } from "node:child_process";
import { readFile, access } from "node:fs/promises";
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

// The test runner sets NODE_ENV=test, which would make Vite build in dev
// mode. A real build starts without it.
const env = { ...process.env, NODE_ENV: undefined };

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
    stdio: "ignore",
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
    { path: "/api/song", status: 200, contains: '"Louder Than Words"' },
    { path: "/api/song/sunday", status: 200, contains: '"Sunday"' },
    { path: "/api/song/rent", status: 404, contains: '"songNotFound"' },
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
