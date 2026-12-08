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
type JoinPathsInput = {
  parent: string;
  child: string;
};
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

// One page in the route tree: its full path, its render mode (its own,
// else its parent's, else the default), and the route it came from.
type PlannedRoute = {
  path: string;
  render: RenderMode;
  route: PrerenderRoute;
};

// Walks the route tree, parents before their children, and lists every
// route that is a page: groups and redirects aren't.
type PlanRoutesInput = {
  routes: ReadonlyArray<PrerenderRoute>;
  render: RenderMode;
  parentPath?: string;
};
function planRoutes(input: PlanRoutesInput): Array<PlannedRoute> {
  const planned: Array<PlannedRoute> = [];

  for (const route of input.routes) {
    let path = route.path;
    if (input.parentPath !== undefined) {
      path = joinPaths({ parent: input.parentPath, child: route.path });
    }
    const render = route.meta?.render ?? input.render;

    const isPage = route.redirect === undefined && !isGroup({ route });
    if (isPage) {
      planned.push({ path, render, route });
    }

    if (route.children !== undefined) {
      const children = planRoutes({
        routes: route.children,
        render,
        parentPath: path,
      });
      planned.push(...children);
    }
  }

  return planned;
}

// The URLs one ssg page produces: its own path, or for a dynamic route,
// whatever its meta.paths lists.
type SsgPathsInput = { planned: PlannedRoute };
async function ssgPaths(input: SsgPathsInput): Promise<Array<string>> {
  if (!isDynamic({ path: input.planned.path })) {
    return [input.planned.path];
  }
  const paths = input.planned.route.meta?.paths;
  if (paths === undefined) {
    throw new Error(
      `Dynamic route ${input.planned.path} is "ssg" but has no meta.paths. Add paths, or set render: "spa".`,
    );
  }
  return await paths();
}

// Every URL to prerender, each listed once. A dynamic route to prerender
// must list its pages in meta.paths, or this throws.
type PathsToPrerenderInput = {
  routes: ReadonlyArray<PrerenderRoute>;
  render: RenderMode;
};
async function pathsToPrerender(
  input: PathsToPrerenderInput,
): Promise<Array<string>> {
  const found: Array<string> = [];
  for (const planned of planRoutes(input)) {
    if (planned.render !== "ssg") {
      continue;
    }
    const paths = await ssgPaths({ planned });
    found.push(...paths);
  }
  return Array.from(new Set(found));
}

// The route paths that render in the browser, like "/room/:id". Static ones
// get a shell file; dynamic ones are matched by the Worker.
type SpaRoutesInput = {
  routes: ReadonlyArray<PrerenderRoute>;
  render: RenderMode;
};
function spaRoutes(input: SpaRoutesInput): Array<string> {
  const found: Array<string> = [];
  for (const planned of planRoutes(input)) {
    if (planned.render === "spa") {
      found.push(planned.path);
    }
  }
  return Array.from(new Set(found));
}

export {
  isDynamic,
  pathsToPrerender,
  spaRoutes,
  type PrerenderRoute,
  type RenderMode,
};
