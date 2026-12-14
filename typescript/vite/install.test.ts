import { execFileSync, spawn } from "node:child_process";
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

// VHS as npm ships it: packed once, then installed into copies of the
// examples outside this repo, so nothing links back to the TypeScript source
// or this repo's pnpm settings. A package that only works linked fails here,
// before it can be published.
const ROOT = join(import.meta.dirname, "../..");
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

let folder = "";
let tarball = "";

beforeAll(async (): Promise<void> => {
  folder = await mkdtemp(join(tmpdir(), "vhs-install-"));
  run({
    cwd: ROOT,
    command: "pnpm",
    args: ["pack", "--pack-destination", folder], // runs vp pack first
  });
  const packed = (await readdir(folder)).find((name: string): boolean => {
    return name.endsWith(".tgz");
  });
  tarball = join(folder, String(packed));
}, 300_000);

afterAll(async (): Promise<void> => {
  await rm(folder, { recursive: true, force: true });
});

// Copies an example out of the repo, its VHS pointed at the tarball. Returns
// the copy's folder.
type CopyExampleInput = { name: string };
async function copyExample(input: CopyExampleInput): Promise<string> {
  const app = join(folder, input.name);
  await cp(join(ROOT, "examples", input.name), app, {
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
  return app;
}

describe("VHS installed from its npm tarball (a copy of superbia)", () => {
  let app = "";

  // With this repo's pnpm settings, so superbia's pinned packages install.
  beforeAll(async (): Promise<void> => {
    app = await copyExample({ name: "superbia" });
    const workspace = await readFile(join(ROOT, "pnpm-workspace.yaml"), "utf8");
    const settings = workspace.slice(workspace.indexOf("# Nothing newer")); // no packages: list
    await writeFile(join(app, "pnpm-workspace.yaml"), settings);
    run({ cwd: app, command: "pnpm", args: ["install"] });
  }, 300_000);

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

  it("runs vp dev, where Vite pre-bundles the installed packages", async () => {
    const origin = "http://localhost:4895";
    const server = spawn(
      "pnpm",
      ["vp", "dev", "--port", "4895", "--strictPort"],
      {
        cwd: app,
        stdio: ["ignore", "pipe", "pipe"],
        detached: true, // its own group, so stopping it stops pnpm's children too
        env,
      },
    );
    let printed = ""; // what vp dev printed, shown if a check fails
    server.stdout.on("data", (chunk: Buffer): void => {
      printed += chunk.toString();
    });
    server.stderr.on("data", (chunk: Buffer): void => {
      printed += chunk.toString();
    });
    try {
      let home: Response | undefined = undefined;
      for (
        let attempt = 0;
        attempt < 120 && server.exitCode === null;
        attempt += 1
      ) {
        try {
          home = await fetch(origin);
          break;
        } catch {
          await new Promise((resolve): void => {
            setTimeout(resolve, 250);
          });
        }
      }
      expect(home?.status, printed).toBe(200);
      // The app's entry is served only once pre-bundling is done.
      const entry = await fetch(origin + "/src/app/main.ts");
      expect(entry.status, printed).toBe(200);
      expect(server.exitCode, printed).toBeNull();
    } finally {
      if (server.pid !== undefined && server.exitCode === null) {
        process.kill(-server.pid);
      }
    }
  }, 120_000);

  it("typechecks the app against the published types", () => {
    run({
      cwd: app,
      command: "pnpm",
      args: ["vp", "exec", "vue-tsc", "--noEmit"],
    });
  }, 120_000);

  it("runs the app's tests inside workerd", () => {
    const output = run({ cwd: app, command: "pnpm", args: ["vp", "test"] });
    expect(output).toContain("12 passed");
  }, 120_000);

  it("builds the app's pages and Workers", async () => {
    run({ cwd: app, command: "pnpm", args: ["vp", "build"] });
    const workers = join(app, ".cloudflare/output/v1/workers");
    await access(join(workers, "default/assets/index.html"));
  }, 180_000);
});

// A new person's first app: only what "Get started" says to do, with none of
// this repo's pnpm settings. If they'd hit a wall installing, so does this.
describe("VHS installed fresh, as Get started says (a copy of web-only)", () => {
  let app = "";

  beforeAll(async (): Promise<void> => {
    app = await copyExample({ name: "web-only" });
    // Get started's one pnpm setting, word for word.
    await writeFile(
      join(app, "pnpm-workspace.yaml"),
      "allowBuilds:\n  workerd: true\n",
    );
    run({ cwd: app, command: "pnpm", args: ["install"] });
  }, 300_000);

  it("typechecks the app against the published types", () => {
    run({
      cwd: app,
      command: "pnpm",
      args: ["vp", "exec", "vue-tsc", "--noEmit"],
    });
  }, 120_000);

  it("builds the app's pages and Worker", async () => {
    run({ cwd: app, command: "pnpm", args: ["vp", "build"] });
    const workers = join(app, ".cloudflare/output/v1/workers");
    await access(join(workers, "default/assets/index.html"));
  }, 180_000);
});
