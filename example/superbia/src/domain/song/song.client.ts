import { createApi } from "@veritable/vhs/client";
import type songRoute from "./song.route.ts";

// The typed client for /api/song, for pages in any domain.
const song = createApi<typeof songRoute>({ baseUrl: "/api/song" });

export { song };
