import type { RenderMode } from "../../vue/typescript/render.ts";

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

// Joins a parent and child path, with no "//" and no missing "/".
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

// A folder with no page of its own (src/pages/songs/ without songs.vue).
type IsGroupInput = { route: PrerenderRoute };
function isGroup(input: IsGroupInput): boolean {
  return (
    input.route.children !== undefined &&
    input.route.component === undefined &&
    input.route.components === undefined
  );
}

// A page: its full path, render mode (own, parent's, default), and route.
type PlannedRoute = {
  path: string;
  render: RenderMode;
  route: PrerenderRoute;
};

// Every route that is a page, parents first; groups and redirects aren't pages.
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

// The URLs an ssg page produces: its path, or its meta.paths when dynamic.
type SsgPathsInput = { planned: PlannedRoute };
async function ssgPaths(input: SsgPathsInput): Promise<Array<string>> {
  if (!isDynamic({ path: input.planned.path })) {
    return [input.planned.path];
  }
  const paths = input.planned.route.meta?.paths;
  if (paths === undefined) {
    throw new Error(
      `Dynamic route ${input.planned.path} is "ssg" but has no meta.paths. ` +
        `Add paths, or set render: "spa".`,
    );
  }
  return await paths();
}

// Every URL to prerender, once each; a dynamic ssg page must list paths.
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

// The paths of pages rendered in the browser, like "/room/:id".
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

// Where the build asks VHS's prerender Worker for the plan and for each page.
const PLAN_PATH = "/_vhs/plan";
const RENDER_PATH = "/_vhs/render";

// The prerender Worker's plan: every ssg path to build, and every spa route.
type Plan = {
  pages: Array<string>;
  spa: Array<string>;
};

export {
  PLAN_PATH,
  RENDER_PATH,
  type Plan,
  isDynamic,
  pathsToPrerender,
  spaRoutes,
  type PrerenderRoute,
  type RenderMode,
};
