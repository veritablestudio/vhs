import { spawn, type ChildProcess, execFileSync } from "node:child_process";
import { readFile, access } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

// The whole pipeline, on the example app: `vp build` (pages prerendered by
// the prerender Worker in workerd), then `vp preview`, which runs the built
// web and API Workers in workerd, Cloudflare's runtime.
const APP = join(import.meta.dirname, "../../../examples/superbia");
const OUTPUT = join(APP, ".cloudflare/output/v1/workers");
const CLIENT = join(OUTPUT, "default/assets");
const PORT = 4890;
const ORIGIN = `http://localhost:${PORT}`;

let preview: ChildProcess | undefined = undefined;

// Waits until the preview server answers, or gives up after a while.
async function waitForPreview(): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      await fetch(ORIGIN);
      return;
    } catch {
      await new Promise((resolve): void => {
        setTimeout(resolve, 250);
      });
    }
  }
  throw new Error("vp preview didn't start.");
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

// The test runner sets NODE_ENV=test, which would make Vite build in dev
// mode. A real build starts without it.
const env = { ...process.env, NODE_ENV: undefined };

beforeAll(async (): Promise<void> => {
  execFileSync("pnpm", ["vp", "build"], { cwd: APP, stdio: "ignore", env });
  preview = spawn(
    "pnpm",
    ["vp", "preview", "--port", String(PORT), "--strictPort"],
    { cwd: APP, stdio: "ignore", detached: true, env },
  );
  await waitForPreview();
}, 120_000);

afterAll((): void => {
  if (preview?.pid !== undefined) {
    // The preview runs under pnpm; end the whole group.
    process.kill(-preview.pid);
  }
});

describe("vp build", () => {
  it("prerenders ssg pages to flat files", async () => {
    const sunday = await builtFile({ file: "songs/sunday.html" });
    expect(sunday).toContain("<title>Sunday · Superbia</title>");
    expect(sunday).toContain("<h1");
    expect(sunday).toContain("diner");
    expect(sunday).toContain("<em>");
    expect(sunday).toContain(
      '<link rel="canonical" href="https://superbia.example/songs/sunday">',
    );
  });

  it("writes the shell for static spa pages", async () => {
    const rehearsal = await builtFile({ file: "rehearsal.html" });
    expect(rehearsal).toMatch(/<div id="app"><\/div>/);
  });

  it("writes 404.html, the sitemap and robots.txt", async () => {
    expect(await builtFile({ file: "404.html" })).toContain("Not found");
    const sitemap = await builtFile({ file: "sitemap.xml" });
    expect(sitemap).toContain("https://superbia.example/songs/boho-days");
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
    { path: "/songs/sunday", status: 200, contains: "Sunday · Superbia" },
    { path: "/rehearsal", status: 200, contains: '<div id="app"></div>' },
    { path: "/api/songs", status: 200, contains: '"ok":true' },
    { path: "/api/songs/rent", status: 404, contains: '"songNotFound"' },
    { path: "/api/nope", status: 404, contains: '"noSuchRoute"' },
  ];

  it.each(cases)("answers $path with $status", async (input: CaseInput) => {
    const response = await fetch(ORIGIN + input.path);
    expect(response.status).toBe(input.status);
    expect(await response.text()).toContain(input.contains);
  });

  // The web Worker's fallback, for paths with no file. To write next.
  it.todo("answers /room/42 with the shell");
  it.todo("answers /songs/rent with 404.html and a 404");
});
