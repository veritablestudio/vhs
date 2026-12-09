import { createApi } from "@veritable/vhs/hono/client";
import type { Api } from "./server.ts";

// The typed client for src/server.ts's API, shared by every page.
const api = createApi<Api>();

export { api };
