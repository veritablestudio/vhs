import { jsonFromResult } from "@veritable/vhs/hono";
import { Hono } from "hono";
import { song } from "./song.service.ts";

// The song routes, mounted at /api/song.
export default new Hono()
  .get("/", (c) => {
    return jsonFromResult({ c, result: song.list() });
  })
  .get("/:slug", (c) => {
    const slug = c.req.param("slug");
    return jsonFromResult({ c, result: song.read({ slug }) });
  });
