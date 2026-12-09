import { createApi } from "@veritable/vhs/hono/client";
import type { Api } from "./api.worker.ts";

// The typed client for src/api.worker.ts's API, shared by every page.
const api = createApi<Api>();

export { api };
