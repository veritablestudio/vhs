import { createServer, jsonFromResult } from "@veritable/vhs/hono";
import { failure, success } from "@veritable/vhs/result";
import { Hono } from "hono";
import { songs, type Song } from "./songs.ts";

// The API, at /api. A plain Hono app: each route answers with a Result.
const api = new Hono()
  .get("/songs", (context) => {
    return jsonFromResult({ context, result: success({ value: songs }) });
  })
  .get("/songs/:slug", (context) => {
    const slug = context.req.param("slug");
    const song = songs.find((candidate: Song): boolean => {
      return candidate.slug === slug;
    });
    if (song === undefined) {
      return jsonFromResult({
        context,
        result: failure({ category: "notFound", code: "songNotFound" }),
      });
    }
    return jsonFromResult({ context, result: success({ value: song }) });
  });

// The browser's typed client reads the API's routes from this type.
type Api = typeof api;

export default createServer({ api });
export { type Api };
