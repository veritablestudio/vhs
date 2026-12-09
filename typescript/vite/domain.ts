import { readdir } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { join } from "node:path";

// The folders an app's code lives in, each with one meaning.
const SOURCE_FOLDERS = ["app", "ui", "domain"];

// What a module in a domain can be: song.service.ts, song.route.ts, ...
const ROLES = [
  "sql",
  "schema",
  "service",
  "route",
  "client",
  "durable",
  "util",
  "test",
];

// Top-level domains VHS's own routes already use, like /api/context.
const RESERVED_DOMAINS = ["/context"];

// Views live in these folders: page/ on a URL, component/ inside views.
const VIEW_FOLDERS = ["page", "component"];
const VIEW_EXTENSIONS = [".vue", ".md", ".swift"];

// One business idea: src/domain/song is "song", mounted at /song.
type Domain = {
  name: string; // the folder's own name, like "setlist"
  path: string; // its URL, like "/song/setlist"
  dir: string; // its folder, from the app's root
};

// The names inside a folder, folders or files, sorted; none if it's missing.
type NamesInsideInput = {
  dir: string;
  kind: "folder" | "file";
};
async function namesInside(input: NamesInsideInput): Promise<Array<string>> {
  let entries: Array<Dirent>;
  try {
    entries = await readdir(input.dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const names: Array<string> = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      continue;
    }
    if (input.kind === "folder" && entry.isDirectory()) {
      names.push(entry.name);
    }
    if (input.kind === "file" && entry.isFile()) {
      names.push(entry.name);
    }
  }
  return names.sort();
}

// Every domain under src/domain, nested ones too: song/setlist is /song/setlist.
type FindDomainsInput = {
  root: string;
  dir?: string;
  path?: string;
};
async function findDomains(input: FindDomainsInput): Promise<Array<Domain>> {
  let dir = "src/domain";
  if (input.dir !== undefined) {
    dir = input.dir;
  }
  let parentPath = "";
  if (input.path !== undefined) {
    parentPath = input.path;
  }

  const domains: Array<Domain> = [];
  for (const name of await namesInside({
    dir: join(input.root, dir),
    kind: "folder",
  })) {
    if (VIEW_FOLDERS.includes(name)) {
      continue;
    }
    const domain = {
      name,
      path: `${parentPath}/${name}`,
      dir: `${dir}/${name}`,
    };
    domains.push(domain);
    domains.push(
      ...(await findDomains({
        root: input.root,
        dir: domain.dir,
        path: domain.path,
      })),
    );
  }
  return domains;
}

// A domain page's file as vue-router should read it: the path under
// src/domain without page/, so .../src/domain/song/page/[slug].vue is
// song/[slug].vue, the URL /song/:slug.
const DOMAIN_FOLDER = "src/domain/";
type DomainPagePathInput = { file: string };
function domainPagePath(input: DomainPagePathInput): string {
  const start = input.file.lastIndexOf(DOMAIN_FOLDER) + DOMAIN_FOLDER.length;
  return input.file.slice(start).replace("/page/", "/");
}

// A domain's routes: song.route.ts, mounted at /api/song.
type RouteFile = {
  path: string;
  file: string;
};
type RouteFilesInput = {
  root: string;
  domains: Array<Domain>;
};
async function routeFiles(input: RouteFilesInput): Promise<Array<RouteFile>> {
  const files: Array<RouteFile> = [];
  for (const domain of input.domains) {
    const file = `${domain.name}.route.ts`;
    const inside = await namesInside({
      dir: join(input.root, domain.dir),
      kind: "file",
    });
    if (inside.includes(file)) {
      files.push({ path: domain.path, file: `${domain.dir}/${file}` });
    }
  }
  return files;
}

// Whether a file in a domain is named domain.role.ts (or a generated .swift).
type IsModuleNameInput = {
  domain: string;
  file: string;
};
function isModuleName(input: IsModuleNameInput): boolean {
  for (const role of ROLES) {
    if (input.file === `${input.domain}.${role}.ts`) {
      return true;
    }
    if (input.file === `${input.domain}.${role}.swift`) {
      return true;
    }
  }
  return false;
}

// Whether a file is a view: .vue, .md or .swift.
type IsViewInput = { file: string };
function isView(input: IsViewInput): boolean {
  return VIEW_EXTENSIONS.some((extension: string): boolean => {
    return input.file.endsWith(extension);
  });
}

// Every way src/ breaks the layout rules, each with its fix.
type LayoutProblemsInput = {
  root: string;
  domains: Array<Domain>;
};
async function layoutProblems(
  input: LayoutProblemsInput,
): Promise<Array<string>> {
  const problems: Array<string> = [];

  for (const folder of await namesInside({
    dir: join(input.root, "src"),
    kind: "folder",
  })) {
    if (!SOURCE_FOLDERS.includes(folder)) {
      problems.push(
        `src/${folder}/: src/ holds only app/, ui/ and domain/. A business idea goes in src/domain/${folder}/.`,
      );
    }
  }
  for (const file of await namesInside({
    dir: join(input.root, "src"),
    kind: "file",
  })) {
    problems.push(
      `src/${file}: files go in src/app/, src/ui/ or a domain in src/domain/.`,
    );
  }
  for (const file of await namesInside({
    dir: join(input.root, "src/domain"),
    kind: "file",
  })) {
    problems.push(
      `src/domain/${file}: every folder in src/domain/ is a domain, and nothing else is. Move it into one.`,
    );
  }

  for (const domain of input.domains) {
    if (RESERVED_DOMAINS.includes(domain.path)) {
      problems.push(
        `${domain.dir}/: /api${domain.path} is VHS's own route. Name the domain something else.`,
      );
    }
    for (const file of await namesInside({
      dir: join(input.root, domain.dir),
      kind: "file",
    })) {
      if (!isModuleName({ domain: domain.name, file })) {
        problems.push(
          `${domain.dir}/${file}: a domain's modules are ${domain.name}.<role>.ts, the role one of ${ROLES.join(", ")}.`,
        );
      }
    }
    for (const folder of VIEW_FOLDERS) {
      const dir = `${domain.dir}/${folder}`;
      for (const file of await namesInside({
        dir: join(input.root, dir),
        kind: "file",
      })) {
        if (!isView({ file })) {
          problems.push(
            `${dir}/${file}: ${folder}/ holds views, .vue, .md or .swift. Code goes beside it as ${domain.name}.<role>.ts.`,
          );
        }
      }
    }
  }
  return problems;
}

export {
  domainPagePath,
  findDomains,
  isModuleName,
  layoutProblems,
  routeFiles,
  type Domain,
  type RouteFile,
};
