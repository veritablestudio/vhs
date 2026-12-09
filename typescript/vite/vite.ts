import { access } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type * as CloudflareVite from "@cloudflare/vite-plugin";
import type { Plugin } from "vite";
import {
  findDomains,
  layoutProblems,
  pageFolders,
  routeFiles,
  type RouteFile,
} from "./domain.ts";
import { importFromApp } from "./resolve.ts";
import { web, type NamedPlugin, type WebOptions } from "./web.ts";

// What runs on Cloudflare, and the web app's page, when the app has one.
const CLOUDFLARE_CONFIG = "cloudflare.config.ts";
const WEB_PAGE = "index.html";

// VHS's prerender Worker, beside this file.
const PRERENDER_WORKER = join(import.meta.dirname, "prerender.worker.ts");

// A Worker as cloudflare.config.ts writes it; only the fields VHS reads.
type WorkerConfig = {
  name: string;
  entrypoint?: unknown;
  compatibilityDate?: string;
  compatibilityFlags?: Array<string>;
  env?: Record<string, unknown>;
};

// Whether the app has a file, relative to its root.
type HasFileInput = {
  root: string;
  file: string;
};
async function hasFile(input: HasFileInput): Promise<boolean> {
  try {
    await access(join(input.root, input.file));
    return true;
  } catch {
    return false;
  }
}

// Whether an export of cloudflare.config.ts is a Worker (from defineWorker).
type IsWorkerConfigInput = { value: unknown };
function isWorkerConfig(input: IsWorkerConfigInput): boolean {
  if (typeof input.value !== "object" || input.value === null) {
    return false;
  }
  return "name" in input.value && "entrypoint" in input.value;
}

// The Workers besides the main one: cloudflare.config.ts's named exports.
type OtherWorkersInput = { root: string };
async function otherWorkers(
  input: OtherWorkersInput,
): Promise<Array<WorkerConfig>> {
  const file = pathToFileURL(join(input.root, CLOUDFLARE_CONFIG)).href;
  const module = (await import(file)) as Record<string, unknown>;
  const workers: Array<WorkerConfig> = [];
  for (const [name, value] of Object.entries(module)) {
    if (name === "default" || !isWorkerConfig({ value })) {
      continue;
    }
    workers.push(value as WorkerConfig);
  }
  return workers;
}

// Whether a binding is to another Worker, like the web Worker's API.
type IsWorkerBindingInput = { binding: unknown };
function isWorkerBinding(input: IsWorkerBindingInput): boolean {
  if (typeof input.binding !== "object" || input.binding === null) {
    return false;
  }
  return "type" in input.binding && input.binding.type === "worker";
}

// The prerender Worker: VHS's file, with the main Worker's date and its
// Worker bindings, so a page reaches the API while it's built.
type PrerenderWorkerInput = { entryWorkerConfig: WorkerConfig };
function prerenderWorker(input: PrerenderWorkerInput): WorkerConfig {
  const main = input.entryWorkerConfig;
  const env: Record<string, unknown> = {};
  for (const [name, binding] of Object.entries(main.env ?? {})) {
    if (isWorkerBinding({ binding })) {
      env[name] = binding;
    }
  }
  return {
    name: `${main.name}-prerender`,
    compatibilityDate: main.compatibilityDate,
    compatibilityFlags: main.compatibilityFlags,
    entrypoint: PRERENDER_WORKER,
    env,
  };
}

// virtual:vhs/routes: every domain's route file, imported, with its path.
type RoutesModuleCodeInput = {
  root: string;
  files: Array<RouteFile>;
};
function routesModuleCode(input: RoutesModuleCodeInput): string {
  const imports: Array<string> = [];
  const entries: Array<string> = [];
  input.files.forEach((file: RouteFile, index: number): void => {
    const path = JSON.stringify(join(input.root, file.file));
    imports.push(`import route${index} from ${path};`);
    entries.push(
      `  { path: ${JSON.stringify(file.path)}, route: route${index} },`,
    );
  });
  return [...imports, "", "export const routes = [", ...entries, "];", ""].join(
    "\n",
  );
}

// Serves virtual:vhs/routes, which the API Worker hands to createServer.
const ROUTES_ID = "virtual:vhs/routes";
const RESOLVED_ROUTES_ID = "\0virtual:vhs/routes";
type RoutesPluginInput = {
  root: string;
  files: Array<RouteFile>;
};
function routesPlugin(input: RoutesPluginInput): Plugin {
  return {
    name: "vhs:routes",
    resolveId: (id: string): string | undefined => {
      if (id === ROUTES_ID) {
        return RESOLVED_ROUTES_ID;
      }
      return undefined;
    },
    load: (id: string): string | undefined => {
      if (id !== RESOLVED_ROUTES_ID) {
        return undefined;
      }
      return routesModuleCode({ root: input.root, files: input.files });
    },
  };
}

// VHS: Cloudflare's plugin for every Worker in cloudflare.config.ts, each
// domain's routes, then the web app's plugins when there's an index.html.
// siteUrl is required only when there's a web side: an API alone has no pages.
type VhsInput = WebOptions & { siteUrl?: string };
async function vhs(
  input: VhsInput = {},
): Promise<Array<NamedPlugin | Array<NamedPlugin>>> {
  const root = process.cwd();
  if (!(await hasFile({ root, file: CLOUDFLARE_CONFIG }))) {
    throw new Error(
      `VHS apps run on Cloudflare: add ${CLOUDFLARE_CONFIG}, which lists their Workers.`,
    );
  }
  const domains = await findDomains({ root });
  const problems = await layoutProblems({ root, domains });
  if (problems.length > 0) {
    throw new Error(
      `The app's layout breaks VHS's rules:\n- ${problems.join("\n- ")}`,
    );
  }
  const hasWeb = await hasFile({ root, file: WEB_PAGE });
  const workers = await otherWorkers({ root });

  const cloudflareVite = (await importFromApp({
    root,
    name: "@cloudflare/vite-plugin",
    subpath: ".",
  })) as typeof CloudflareVite;
  const options: CloudflareVite.PluginConfig = {
    auxiliaryWorkers: workers.map((worker: WorkerConfig) => {
      return { config: worker as CloudflareVite.WorkerConfig };
    }),
  };
  if (hasWeb) {
    options.prerenderWorker = {
      config: (provider: {
        entryWorkerConfig: CloudflareVite.WorkerConfig;
      }): CloudflareVite.WorkerConfig => {
        return prerenderWorker({
          entryWorkerConfig: provider.entryWorkerConfig as WorkerConfig,
        }) as CloudflareVite.WorkerConfig;
      },
    };
  }

  // Cloudflare's plugin comes first: VHS's prerender runs after it has
  // written every Worker.
  const plugins: Array<NamedPlugin | Array<NamedPlugin>> = [
    cloudflareVite.cloudflare(options),
    routesPlugin({ root, files: await routeFiles({ root, domains }) }),
  ];
  if (hasWeb) {
    if (input.siteUrl === undefined) {
      throw new Error(
        `This app has a web side (${WEB_PAGE}), so vhs() needs its address: vhs({ siteUrl: "https://example.com" }).`,
      );
    }
    plugins.push(
      ...(await web({
        ...input,
        siteUrl: input.siteUrl,
        pageFolders: await pageFolders({ root, domains }),
      })),
    );
  }
  return plugins;
}

export { vhs, type VhsInput };
