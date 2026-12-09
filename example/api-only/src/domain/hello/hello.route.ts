import { jsonFromResult } from "@veritable/vhs/hono";
import { success } from "@veritable/vhs/result";
import { Hono } from "hono";

// The hello routes, mounted at /api/hello.
export default new Hono().get("/", (context) => {
  return jsonFromResult({
    context,
    result: success({ value: "No day but today" }),
  });
});
