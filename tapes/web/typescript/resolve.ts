import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Why this file exists: web() wires plugins like Nuxt UI's. If it imported
// them directly, Node would find vhs's own copies, and an app could end up
// with two of each (two Vues on one page silently break it). So web() loads
// each plugin from the app's node_modules, the copy the app actually uses.

// The conditions to look for in a package's "exports", best first. A plugin
// runs in Node as an ES module, so "import" wins.
const CONDITIONS = ["import", "default", "node"];

// Where an "exports" entry points, like "./dist/vite.mjs". An entry is a
// path, or an object of conditions whose values are entries again.
type ExportTargetInput = { entry: unknown };
function exportTarget(input: ExportTargetInput): string | undefined {
  if (typeof input.entry === "string") {
    return input.entry;
  }
  if (typeof input.entry !== "object" || input.entry === null) {
    return undefined;
  }
  for (const condition of CONDITIONS) {
    if (!(condition in input.entry)) {
      continue;
    }
    const nested = (input.entry as Record<string, unknown>)[condition];
    const target = exportTarget({ entry: nested });
    if (target !== undefined) {
      return target;
    }
  }
  return undefined;
}

// The file a package exposes at a subpath, like "./vite", read from its
// package.json. The main entry is subpath ".".
type SubpathTargetInput = {
  packageJson: unknown;
  subpath: string;
};
function subpathTarget(input: SubpathTargetInput): string | undefined {
  if (typeof input.packageJson !== "object" || input.packageJson === null) {
    return undefined;
  }
  if (!("exports" in input.packageJson)) {
    return undefined;
  }
  const exports = input.packageJson.exports;
  if (typeof exports === "string") {
    if (input.subpath === ".") {
      return exports;
    }
    return undefined;
  }
  if (typeof exports !== "object" || exports === null) {
    return undefined;
  }
  // "exports" is either a map of subpaths, or the conditions for "." alone.
  const keys = Object.keys(exports);
  const isSubpathMap = keys.some((key: string): boolean => {
    return key.startsWith(".");
  });
  if (!isSubpathMap) {
    if (input.subpath === ".") {
      return exportTarget({ entry: exports });
    }
    return undefined;
  }
  if (!Object.hasOwn(exports, input.subpath)) {
    return undefined;
  }
  const entry = (exports as Record<string, unknown>)[input.subpath];
  return exportTarget({ entry });
}

// Imports a package the way the app at root would: from root's
// node_modules. Throws when the app hasn't installed it.
type ImportFromAppInput = {
  root: string;
  name: string;
  subpath: string;
};
async function importFromApp(input: ImportFromAppInput): Promise<unknown> {
  let packageDir: string;
  try {
    packageDir = await realpath(join(input.root, "node_modules", input.name));
  } catch {
    throw new Error(
      `${input.name} isn't installed in ${input.root}. Add it to the app: pnpm add ${input.name}`,
    );
  }
  const packageJson: unknown = JSON.parse(
    await readFile(join(packageDir, "package.json"), "utf8"),
  );
  const target = subpathTarget({ packageJson, subpath: input.subpath });
  if (target === undefined) {
    throw new Error(
      `${input.name} has no "${input.subpath}" export that Node can import.`,
    );
  }
  return await import(pathToFileURL(join(packageDir, target)).href);
}

export { exportTarget, importFromApp, subpathTarget };
