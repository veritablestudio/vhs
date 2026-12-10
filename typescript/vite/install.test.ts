import { execFileSync } from "node:child_process";
import {
  access,
  cp,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

// VHS as npm ships it: packed, then installed into a copy of superbia outside
// this repo, so nothing links back to the TypeScript source. A package that
// only works linked fails here, before it can be published.
const ROOT = join(import.meta.dirname, "../..");
const APP = join(ROOT, "example/superbia");
const SKIPPED = ["node_modules", ".cloudflare", ".wrangler", "dist"];

// Without the test runner's NODE_ENV and VITEST, as a person's shell would be.
const env: Record<string, string | undefined> = {};
for (const [name, value] of Object.entries(process.env)) {
  if (name === "NODE_ENV" || name.startsWith("VITEST")) {
    continue;
  }
  env[name] = value;
}

// Runs a command in a folder; a failure's output lands in the test's error.
type RunInput = {
  cwd: string;
  command: string;
  args: Array<string>;
};
function run(input: RunInput): string {
  return execFileSync(input.command, input.args, {
    cwd: input.cwd,
    stdio: "pipe",
    env,
    encoding: "utf8",
  });
}

describe("VHS installed from its npm tarball (a copy of superbia)", () => {
  let folder = "";
  let app = "";

  beforeAll(async (): Promise<void> => {
    folder = await mkdtemp(join(tmpdir(), "vhs-install-"));
    app = join(folder, "superbia");
    run({
      cwd: ROOT,
      command: "pnpm",
      args: ["pack", "--pack-destination", folder], // runs vp pack first
    });
    const packed = (await readdir(folder)).find((name: string): boolean => {
      return name.endsWith(".tgz");
    });
    const tarball = join(folder, String(packed));

    await cp(APP, app, {
      recursive: true,
      filter: (source: string): boolean => {
        return !SKIPPED.includes(basename(source));
      },
    });
    const manifest = JSON.parse(
      await readFile(join(app, "package.json"), "utf8"),
    ) as {
      dependencies: Record<string, string>;
      packageManager?: string;
    };
    manifest.dependencies["@veritable/vhs"] = `file:${tarball}`;
    manifest.packageManager = "pnpm@12.11.2";
    await writeFile(
      join(app, "package.json"),
      `${JSON.stringify(manifest, undefined, 2)}\n`,
    );
    const workspace = await readFile(join(ROOT, "pnpm-workspace.yaml"), "utf8");
    const settings = workspace.slice(workspace.indexOf("# Nothing newer")); // no packages: list
    await writeFile(join(app, "pnpm-workspace.yaml"), settings);

    run({ cwd: app, command: "pnpm", args: ["install"] });
  }, 300_000);

  afterAll(async (): Promise<void> => {
    await rm(folder, { recursive: true, force: true });
  });

  it("ships compiled JavaScript, not the TypeScript source", async () => {
    const installed = join(app, "node_modules/@veritable/vhs");
    await access(join(installed, "dist/vite/index.js"));
    await expect(access(join(installed, "typescript"))).rejects.toThrow();
  });

  it("loads vhs() without the API's packages, for a site with no database", async () => {
    const installed = join(app, "node_modules/@veritable/vhs");
    const seen = new Set<string>();
    const queue = [join(installed, "dist/vite/index.js")];
    const packages: Array<string> = [];
    while (queue.length > 0) {
      const file = String(queue.pop());
      if (seen.has(file)) {
        continue;
      }
      seen.add(file);
      const code = await readFile(file, "utf8");
      for (const match of code.matchAll(
        /^(?:import|export)[^"';]*["']([^"']+)["']/gm,
      )) {
        const target = String(match[1]);
        if (target.startsWith(".")) {
          queue.push(join(dirname(file), target)); // VHS's own files, followed
          continue;
        }
        packages.push(target);
      }
    }
    const database = packages.filter((name: string): boolean => {
      return name.startsWith("drizzle-orm") || name === "pg";
    });
    expect(database).toEqual([]);
  });

  it("typechecks the app against the published types", () => {
    run({
      cwd: app,
      command: "pnpm",
      args: ["vp", "exec", "vue-tsc", "--noEmit"],
    });
  }, 120_000);

  it("runs the app's tests inside workerd", () => {
    const output = run({ cwd: app, command: "pnpm", args: ["vp", "test"] });
    expect(output).toContain("4 passed");
  }, 120_000);

  it("builds the app's pages and Workers", async () => {
    run({ cwd: app, command: "pnpm", args: ["vp", "build"] });
    const workers = join(app, ".cloudflare/output/v1/workers");
    await access(join(workers, "default/assets/index.html"));
  }, 180_000);
});
