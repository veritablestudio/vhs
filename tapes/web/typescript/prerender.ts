type RenderMode = "ssg" | "spa";

type PrerenderRoute = {
  path: string;
  component?: unknown;
  components?: unknown;
  redirect?: unknown;
  meta?: {
    render?: RenderMode;
    paths?: () => Array<string> | Promise<Array<string>>;
  };
  children?: ReadonlyArray<PrerenderRoute>;
};

// A path is dynamic if it has a param (:slug) or a wildcard (*).
type IsDynamicInput = { path: string };
function isDynamic(input: IsDynamicInput): boolean {
  return input.path.includes(":") || input.path.includes("*");
}

// Joins a parent and a child path into one URL, without "//" or a missing "/".
type JoinPathsInput = { parent: string; child: string };
function joinPaths(input: JoinPathsInput): string {
  if (input.child.length === 0) {
    return input.parent;
  }
  if (input.child.startsWith("/")) {
    return input.child;
  }
  if (input.parent.endsWith("/")) {
    return input.parent + input.child;
  }
  return input.parent + "/" + input.child;
}

// A folder of pages with no page of its own: file-based routing makes one
// for src/pages/songs/ when there's no songs.vue. It groups children only.
type IsGroupInput = { route: PrerenderRoute };
function isGroup(input: IsGroupInput): boolean {
  return (
    input.route.children !== undefined &&
    input.route.component === undefined &&
    input.route.components === undefined
  );
}

// The pages one route itself produces, ignoring its children.
type OwnPathsInput = {
  route: PrerenderRoute;
  fullPath: string;
  render: RenderMode;
};
async function ownPaths(input: OwnPathsInput): Promise<Array<string>> {
  if (input.route.redirect !== undefined) {
    return [];
  }
  if (isGroup({ route: input.route })) {
    return [];
  }
  if (input.render === "spa") {
    return [];
  }
  if (!isDynamic({ path: input.fullPath })) {
    return [input.fullPath];
  }
  if (input.route.meta?.paths === undefined) {
    throw new Error(
      `Dynamic route ${input.fullPath} is "ssg" but has no meta.paths. Add paths, or set render: "spa".`,
    );
  }
  return await input.route.meta.paths();
}

// Walks the route tree, parents before their children. Private: only
// pathsToPrerender knows about parentPath.
type CollectPathsInput = {
  routes: ReadonlyArray<PrerenderRoute>;
  render: RenderMode;
  parentPath?: string;
};
async function collectPaths(input: CollectPathsInput): Promise<Array<string>> {
  const found: Array<string> = [];

  for (const route of input.routes) {
    let fullPath = route.path;
    if (input.parentPath !== undefined) {
      fullPath = joinPaths({ parent: input.parentPath, child: route.path });
    }
    const render = route.meta?.render ?? input.render;

    const routePaths = await ownPaths({ route, fullPath, render });
    found.push(...routePaths);

    if (route.children !== undefined) {
      const childPaths = await collectPaths({
        routes: route.children,
        render,
        parentPath: fullPath,
      });
      found.push(...childPaths);
    }
  }

  return found;
}

// Every URL to prerender, each listed once. A route's render mode is its own,
// else its parent's, else the default. A dynamic route to prerender must list
// its pages in meta.paths, or this throws.
type PathsToPrerenderInput = {
  routes: ReadonlyArray<PrerenderRoute>;
  render: RenderMode;
};
async function pathsToPrerender(
  input: PathsToPrerenderInput,
): Promise<Array<string>> {
  const found = await collectPaths({
    routes: input.routes,
    render: input.render,
  });
  return Array.from(new Set(found));
}

export { pathsToPrerender, type PrerenderRoute, type RenderMode };
