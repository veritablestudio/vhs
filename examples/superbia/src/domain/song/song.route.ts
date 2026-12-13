import { zValidator } from "@hono/zod-validator";
import { badRequestOnInvalid, jsonFromResult } from "@veritable/vhs/hono";
import { Hono } from "hono";
import { SongCreateInput } from "./song.schema.ts";
import { song } from "./song.service.ts";

// The song routes, mounted at /api/song. Each checks its input, calls one
// service function, and answers its Result.
export default new Hono()
  .get("/", async (c) => {
    const result = await song.list({
      resources: c.var.resources,
      context: c.var.context,
      input: {}, // no filters yet
    });
    return jsonFromResult({ c, result });
  })
  .get("/:slug", async (c) => {
    const result = await song.read({
      resources: c.var.resources,
      context: c.var.context,
      input: { slug: c.req.param("slug") },
    });
    return jsonFromResult({ c, result });
  })
  .post(
    "/",
    zValidator("json", SongCreateInput, badRequestOnInvalid),
    async (c) => {
      const result = await song.create({
        resources: c.var.resources,
        context: c.var.context,
        input: c.req.valid("json"),
      });
      return jsonFromResult({ c, result });
    },
  );
