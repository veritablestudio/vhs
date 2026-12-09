import { access, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// Plugins load from the app, so a linked vhs never brings a second Vue.

// Conditions to follow in "exports", best first: plugins are ES modules.
const CONDITIONS = ["import", "default", "node"];

// Where an "exports" entry points, like "./dist/vite.mjs".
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

// The file a package exposes at a subpath like "./vite"; the main entry is ".".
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
  const keys = Object.keys(exports); // subpaths, or conditions for "."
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

// Imports a package from the app's node_modules, or says how to install it.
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
      `${input.name} isn't installed in ${input.root}. ` +
        `Add it to the app: pnpm add ${input.name}`,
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

// The packages the app hasn't installed, from a list it needs.
type MissingPackagesInput = {
  root: string;
  names: Array<string>;
};
async function missingPackages(
  input: MissingPackagesInput,
): Promise<Array<string>> {
  const missing: Array<string> = [];
  for (const name of input.names) {
    try {
      await access(join(input.root, "node_modules", name));
    } catch {
      missing.push(name);
    }
  }
  return missing;
}

export { exportTarget, importFromApp, missingPackages, subpathTarget };
