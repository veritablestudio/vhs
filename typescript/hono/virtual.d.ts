// The module vhs() generates in memory: every domain's routes, from its
// src/domain/<name>/<name>.route.ts. It only exists while vhs() runs.
declare module "virtual:vhs/routes" {
  import type { ApiRoute } from "@veritable/vhs/hono";

  const routes: Array<ApiRoute>;

  export { routes };
}
