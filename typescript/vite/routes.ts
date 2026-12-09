import { join, sep } from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import {
  findDomains,
  layoutProblems,
  routeFiles,
  type RouteFile,
} from "./domain.ts";
import { generateClients } from "./generate.ts";

// The module the API Worker imports: every domain's routes, with its path.
const ROUTES_ID = "virtual:vhs/routes";
const RESOLVED_ROUTES_ID = "\0virtual:vhs/routes";

// virtual:vhs/routes's code: each route file imported, then listed.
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

// Whether a change in dev can add or remove a domain or its routes.
type ChangesRoutesInput = {
  root: string;
  path: string;
  isFolder: boolean;
};
function changesRoutes(input: ChangesRoutesInput): boolean {
  const domainDir = join(input.root, "src", "domain") + sep;
  if (!input.path.startsWith(domainDir)) {
    return false;
  }
  if (input.isFolder) {
    return true;
  }
  return input.path.endsWith(".route.ts");
}

// Whether a saved file can change what the clients look like: any of the
// app's TypeScript except the clients themselves, or the hand-written
// context.swift that VHS checks.
type ChangesClientsInput = {
  root: string;
  path: string;
};
function changesClients(input: ChangesClientsInput): boolean {
  if (!input.path.startsWith(join(input.root, "src") + sep)) {
    return false;
  }
  if (input.path === join(input.root, "src/app/context.swift")) {
    return true;
  }
  if (input.path.endsWith(".client.ts") || input.path.endsWith(".d.ts")) {
    return false;
  }
  return input.path.endsWith(".ts");
}

// Rewrites the clients after a save, and says in the terminal what's wrong.
type RefreshClientsInput = {
  root: string;
  server: ViteDevServer;
};
async function refreshClients(input: RefreshClientsInput): Promise<void> {
  const domains = await findDomains({ root: input.root });
  const generated = await generateClients({ root: input.root, domains });
  for (const problem of generated.problems) {
    input.server.config.logger.error(`[vhs] ${problem}`);
  }
}

// After a domain or route file comes or goes: rebuild the routes, say what
// breaks the layout, and reload whatever imported them.
type RefreshRoutesInput = {
  root: string;
  server: ViteDevServer;
};
async function refreshRoutes(input: RefreshRoutesInput): Promise<void> {
  const domains = await findDomains({ root: input.root });
  const problems = await layoutProblems({ root: input.root, domains });
  for (const problem of problems) {
    input.server.config.logger.error(`[vhs] ${problem}`);
  }
  for (const environment of Object.values(input.server.environments)) {
    const module = environment.moduleGraph.getModuleById(RESOLVED_ROUTES_ID);
    if (module === undefined) {
      continue;
    }
    environment.moduleGraph.invalidateModule(module);
    environment.hot.send({ type: "full-reload" });
  }
}

// Serves virtual:vhs/routes, read from the folders each time it loads, so a
// new domain's routes work without restarting.
type RoutesPluginInput = { root: string };
function routesPlugin(input: RoutesPluginInput): Plugin {
  return {
    name: "vhs:routes",
    resolveId: (id: string): string | undefined => {
      if (id === ROUTES_ID) {
        return RESOLVED_ROUTES_ID;
      }
      return undefined;
    },
    load: async (id: string): Promise<string | undefined> => {
      if (id !== RESOLVED_ROUTES_ID) {
        return undefined;
      }
      const domains = await findDomains({ root: input.root });
      const files = await routeFiles({ root: input.root, domains });
      return routesModuleCode({ root: input.root, files });
    },
    configureServer: (server: ViteDevServer): void => {
      let waiting: ReturnType<typeof setTimeout> | undefined = undefined;
      const onChange = (path: string, isFolder: boolean): void => {
        if (changesRoutes({ root: input.root, path, isFolder })) {
          void refreshRoutes({ root: input.root, server });
        }
        if (isFolder || !changesClients({ root: input.root, path })) {
          return;
        }
        clearTimeout(waiting);
        waiting = setTimeout((): void => {
          void refreshClients({ root: input.root, server });
        }, 100); // one rewrite for a burst of saves
      };
      server.watcher.on("change", (path: string): void => {
        onChange(path, false);
      });
      server.watcher.on("add", (path: string): void => {
        onChange(path, false);
      });
      server.watcher.on("unlink", (path: string): void => {
        onChange(path, false);
      });
      server.watcher.on("addDir", (path: string): void => {
        onChange(path, true);
      });
      server.watcher.on("unlinkDir", (path: string): void => {
        onChange(path, true);
      });
    },
  };
}

export { changesClients, changesRoutes, routesModuleCode, routesPlugin };
