import { jsonFromResult } from "@veritable/vhs/hono";
import { Hono } from "hono";
import { song } from "./song.service.ts";

// The song routes, mounted at /api/song.
export default new Hono()
  .get("/", (context) => {
    return jsonFromResult({ context, result: song.list() });
  })
  .get("/:slug", (context) => {
    const slug = context.req.param("slug");
    return jsonFromResult({ context, result: song.get({ slug }) });
  });
