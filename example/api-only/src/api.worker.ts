import { createServer, jsonFromResult } from "@veritable/vhs/hono";
import { success } from "@veritable/vhs/result";
import { Hono } from "hono";

// The API, at /api, with no web side in front of it.
const api = new Hono().get("/hello", (context) => {
  return jsonFromResult({
    context,
    result: success({ value: "No day but today" }),
  });
});

export default createServer({ api });
