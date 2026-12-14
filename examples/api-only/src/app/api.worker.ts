import { createServer } from "@veritable/vhs/hono";
import { routes } from "virtual:vhs/routes";

// Realtime's two Durable Objects, which cloudflare.config.ts declares.
export { VhsChannel, VhsPerson } from "@veritable/vhs/hono/realtime";

// The API Worker: every domain's routes, each under /api/<domain>.
export default createServer({ routes });
