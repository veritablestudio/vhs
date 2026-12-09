import { createServer } from "@veritable/vhs/hono";
import { routes } from "virtual:vhs/routes";

// The API Worker: every domain's routes, each under /api/<domain>.
export default createServer({ routes });
