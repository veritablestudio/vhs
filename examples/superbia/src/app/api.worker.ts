import { createServer } from "@veritable/vhs/hono";
import { routes } from "virtual:vhs/routes";
import { GUEST, type Context } from "./context.ts";

// The API Worker: every domain's routes, each under /api/<domain>, with the
// context built once per request, and who its emails come from. Everyone is
// a guest until there's login.
export default createServer<Context>({
  routes,
  email: { from: { email: "hello@superbia.example", name: "Superbia" } },
  contextFromRequest: (): Context => {
    return GUEST;
  },
});
