import { access } from "node:fs/promises";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type * as CloudflareVite from "@cloudflare/vite-plugin";
import { findDomains, layoutProblems, type Domain } from "./domain.ts";
import { generateClients } from "./generate.ts";
import { importFromApp } from "./resolve.ts";
import { TEST_DATABASE_URL_KEY } from "../hono/test.env.ts"; // not test.ts, which loads the database
import { routesPlugin } from "./routes.ts";
import { web, type NamedPlugin, type WebOptions } from "./web.ts";

// What runs on Cloudflare, and the web app's page, when the app has one.
const CLOUDFLARE_CONFIG = "cloudflare.config.ts";
const WEB_PAGE = "index.html";

// .ts here, .js once packed for npm: sibling files share this file's.
const OWN_EXTENSION = extname(import.meta.filename);

// VHS's prerender Worker, beside this file.
const PRERENDER_WORKER = join(
  import.meta.dirname,
  `prerender.worker${OWN_EXTENSION}`,
);

// What vp test runs once before the tests: the test database's template.
const DATABASE_SETUP = join(
  import.meta.dirname,
  `database.setup${OWN_EXTENSION}`,
);

// A Worker as cloudflare.config.ts writes it; only the fields VHS reads.
type WorkerConfig = {
  name: string;
  entrypoint?: unknown;
  compatibilityDate?: string;
  compatibilityFlags?: Array<string>;
  env?: Record<string, unknown>;
  exports?: Record<string, unknown>; // the Durable Objects it exports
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

// The Worker the app's tests call: the API. Beside a web app it's the other
// Worker in cloudflare.config.ts; an API alone is the main one.
type ApiWorkerInput = {
  root: string;
  hasWeb: boolean;
};
async function apiWorker(
  input: ApiWorkerInput,
): Promise<WorkerConfig | undefined> {
  if (input.hasWeb) {
    const workers = await otherWorkers({ root: input.root });
    return workers[0];
  }
  const file = pathToFileURL(join(input.root, CLOUDFLARE_CONFIG)).href;
  const module = (await import(file)) as {
    default?: { worker?: WorkerConfig };
  };
  if (module.default === undefined) {
    return undefined;
  }
  return module.default.worker;
}

// A Hyperdrive binding as cloudflare.config.ts writes it.
type HyperdriveConfig = {
  type: "hyperdrive";
  dev?: { connectionString?: string };
};

// Each Hyperdrive binding's local connection string, for Miniflare.
type LocalHyperdrivesInput = { worker: WorkerConfig };
function localHyperdrives(
  input: LocalHyperdrivesInput,
): Record<string, string> {
  const hyperdrives: Record<string, string> = {};
  if (input.worker.env === undefined) {
    return hyperdrives;
  }
  for (const [name, binding] of Object.entries(input.worker.env)) {
    if (typeof binding !== "object" || binding === null) {
      continue;
    }
    const hyperdrive = binding as HyperdriveConfig;
    if (hyperdrive.type !== "hyperdrive") {
      continue;
    }
    if (hyperdrive.dev?.connectionString !== undefined) {
      hyperdrives[name] = hyperdrive.dev.connectionString;
    }
  }
  return hyperdrives;
}

// Whether an entry of a Worker's exports is a Durable Object class.
type IsDurableObjectExportInput = { entry: unknown };
function isDurableObjectExport(input: IsDurableObjectExportInput): boolean {
  if (typeof input.entry !== "object" || input.entry === null) {
    return false;
  }
  return "type" in input.entry && input.entry.type === "durable-object";
}

// The Durable Object classes a Worker exports, as Miniflare takes them, so
// tests reach VhsChannel and VhsPerson through ctx.exports like production.
type LocalDurableObjectsInput = { worker: WorkerConfig };
function localDurableObjects(
  input: LocalDurableObjectsInput,
): Record<string, { className: string; useSQLite: boolean }> {
  const durableObjects: Record<
    string,
    { className: string; useSQLite: boolean }
  > = {};
  if (input.worker.exports === undefined) {
    return durableObjects;
  }
  for (const [name, entry] of Object.entries(input.worker.exports)) {
    if (isDurableObjectExport({ entry })) {
      durableObjects[name] = { className: name, useSQLite: true };
    }
  }
  return durableObjects;
}

// What Cloudflare's test plugin is given: the API Worker's entrypoint and
// settings, so tests run inside workerd like production. Its config: true
// would only test the main Worker, which beside a web app is the web one.
type CloudflareTestOptionsInput = {
  worker: WorkerConfig;
  databaseUrl?: string;
};
function cloudflareTestOptions(
  input: CloudflareTestOptionsInput,
): Record<string, unknown> {
  const bindings: Record<string, string> = {};
  if (input.databaseUrl !== undefined) {
    bindings[TEST_DATABASE_URL_KEY] = input.databaseUrl; // read as process.env
  }
  return {
    main: input.worker.entrypoint,
    miniflare: {
      compatibilityDate: input.worker.compatibilityDate,
      compatibilityFlags: input.worker.compatibilityFlags,
      hyperdrives: localHyperdrives({ worker: input.worker }),
      durableObjects: localDurableObjects({ worker: input.worker }),
      bindings,
    },
  };
}

// An app with tables needs a database: any domain's .sql.ts means the API
// Worker must bind DB to Hyperdrive, checked before anything runs.
type DatabaseProblemsInput = {
  root: string;
  domains: Array<Domain>;
  worker: WorkerConfig | undefined;
};
async function databaseProblems(
  input: DatabaseProblemsInput,
): Promise<Array<string>> {
  let tables: Domain | undefined = undefined;
  for (const domain of input.domains) {
    const file = `${domain.dir}/${domain.name}.sql.ts`;
    if (await hasFile({ root: input.root, file })) {
      tables = domain;
      break;
    }
  }
  if (tables === undefined) {
    return [];
  }
  let binding: unknown = undefined;
  if (input.worker !== undefined && input.worker.env !== undefined) {
    binding = input.worker.env.DB;
  }
  const hyperdrive = binding as HyperdriveConfig | undefined;
  if (hyperdrive !== undefined && hyperdrive.type === "hyperdrive") {
    return [];
  }
  return [
    `${tables.dir}/${tables.name}.sql.ts has tables, but the API Worker has no database. In ${CLOUDFLARE_CONFIG}, add DB: bindings.hyperdrive({ id, dev: { connectionString } }) to its env.`,
  ];
}

// Realtime's two Durable Objects, which every API Worker exports.
const REALTIME_EXPORTS = ["VhsChannel", "VhsPerson"];

// Every app with an API is live, with no off switch: its Worker exports
// realtime's objects and has the database their notes are saved in.
type RealtimeProblemsInput = { worker: WorkerConfig | undefined };
function realtimeProblems(input: RealtimeProblemsInput): Array<string> {
  const worker = input.worker;
  if (worker === undefined) {
    return []; // a site: no API, no socket
  }
  const problems: Array<string> = [];
  const missing = REALTIME_EXPORTS.filter((name: string): boolean => {
    if (worker.exports === undefined) {
      return true;
    }
    return !isDurableObjectExport({ entry: worker.exports[name] });
  });
  if (missing.length > 0) {
    problems.push(
      `The API Worker doesn't export ${missing.join(" and ")}, realtime's objects. In ${CLOUDFLARE_CONFIG}, give it exports: { VhsChannel: exports.durableObject({ storage: "sqlite" }), VhsPerson: exports.durableObject({ storage: "sqlite" }) }; in src/app/api.worker.ts, add export { VhsChannel, VhsPerson } from "@veritable/vhs/hono/realtime".`,
    );
  }
  let binding: unknown = undefined;
  if (worker.env !== undefined) {
    binding = worker.env.DB;
  }
  const hyperdrive = binding as HyperdriveConfig | undefined;
  if (hyperdrive === undefined || hyperdrive.type !== "hyperdrive") {
    problems.push(
      `Realtime saves its notes in Postgres, so the API Worker needs a database. In ${CLOUDFLARE_CONFIG}, add DB: bindings.hyperdrive({ id, dev: { connectionString } }) to its env.`,
    );
  }
  return problems;
}

// While vp test runs: the test database, made once per run for testServer.
type TestPluginInput = { databaseUrl?: string };
function testPlugin(input: TestPluginInput): NamedPlugin {
  return {
    name: "vhs:test",
    config: (): Record<string, unknown> => {
      if (input.databaseUrl === undefined) {
        return {};
      }
      return {
        test: {
          globalSetup: [DATABASE_SETUP],
          env: { [TEST_DATABASE_URL_KEY]: input.databaseUrl },
        },
      };
    },
  } as NamedPlugin;
}

// The plugins for vp test: each domain's routes, the test database, and,
// when the app has an API, Cloudflare's plugin running tests in workerd.
type TestPluginsInput = {
  root: string;
  databaseUrl?: string;
};
async function testPlugins(
  input: TestPluginsInput,
): Promise<Array<NamedPlugin>> {
  const plugins: Array<NamedPlugin> = [
    routesPlugin({ root: input.root }),
    testPlugin({ databaseUrl: input.databaseUrl }),
  ];
  const hasWeb = await hasFile({ root: input.root, file: WEB_PAGE });
  const worker = await apiWorker({ root: input.root, hasWeb });
  if (worker === undefined || typeof worker.entrypoint !== "string") {
    return plugins;
  }
  const cloudflareTest = (await importFromApp({
    root: input.root,
    name: "@cloudflare/vitest-plugin",
    subpath: ".",
  })) as {
    cloudflareTest: (options: Record<string, unknown>) => NamedPlugin;
  };
  plugins.push(
    cloudflareTest.cloudflareTest(
      cloudflareTestOptions({ worker, databaseUrl: input.databaseUrl }),
    ),
  );
  return plugins;
}

// VHS: Cloudflare's plugin for every Worker in cloudflare.config.ts, each
// domain's routes, then the web app's plugins when there's an index.html.
// siteUrl is required only when there's a web side: an API alone has no pages.
// databaseUrl is the local Postgres, which tests copy their databases from.
type VhsInput = WebOptions & {
  siteUrl?: string;
  databaseUrl?: string;
};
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
  const api = await apiWorker({
    root,
    hasWeb: await hasFile({ root, file: WEB_PAGE }),
  });
  problems.push(...(await databaseProblems({ root, domains, worker: api })));
  problems.push(...realtimeProblems({ worker: api }));
  if (problems.length > 0) {
    throw new Error(
      `The app's layout breaks VHS's rules:\n- ${problems.join("\n- ")}`,
    );
  }
  const generated = await generateClients({ root, domains });
  if (generated.problems.length > 0) {
    throw new Error(
      `VHS can't write the clients:\n- ${generated.problems.join("\n- ")}`,
    );
  }
  if (process.env.VITEST !== undefined) {
    return await testPlugins({ root, databaseUrl: input.databaseUrl });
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
    routesPlugin({ root }),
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
        hasApi: workers.length > 0, // the API is the web Worker's neighbor
      })),
    );
  }
  return plugins;
}

export { databaseProblems, realtimeProblems, vhs, type VhsInput };
