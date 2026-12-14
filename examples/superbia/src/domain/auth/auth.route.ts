import { zValidator } from "@hono/zod-validator";
import {
  appendHeaders,
  badRequestOnInvalid,
  jsonFromResult,
} from "@veritable/vhs/hono";
import { success } from "@veritable/vhs";
import { Hono } from "hono";
import { AuthCodeCreateInput, AuthSessionCreateInput } from "./auth.schema.ts";
import { resultFromAuth, sendCode } from "./auth.service.ts";

// The sign-in routes, mounted at /api/auth. Signing in and out set cookies,
// which is HTTP, so they call Better Auth here and put its headers on the
// response. Each tells the browser its context changed.
export default new Hono()
  .post(
    "/code",
    zValidator("json", AuthCodeCreateInput, badRequestOnInvalid),
    async (c) => {
      const result = await sendCode({
        resources: c.var.resources,
        context: c.var.context,
        input: c.req.valid("json"),
      });
      return jsonFromResult({ c, result });
    },
  )
  .post(
    "/session",
    zValidator("json", AuthSessionCreateInput, badRequestOnInvalid),
    async (c) => {
      const signedIn = await resultFromAuth({
        call: async () => {
          return await c.var.resources.auth.api.signInEmailOTP({
            body: c.req.valid("json"),
            headers: c.req.raw.headers,
            returnHeaders: true,
          });
        },
      });
      if (!signedIn.ok) {
        return jsonFromResult<undefined>({ c, result: signedIn });
      }
      appendHeaders({ c, headers: signedIn.value.headers });
      await c.var.resources.channels.publish({ channel: "context" });
      return jsonFromResult({ c, result: success({ value: undefined }) });
    },
  )
  .delete("/session", async (c) => {
    const signedOut = await resultFromAuth({
      call: async () => {
        return await c.var.resources.auth.api.signOut({
          headers: c.req.raw.headers,
          returnHeaders: true,
        });
      },
    });
    if (!signedOut.ok) {
      return jsonFromResult<undefined>({ c, result: signedOut });
    }
    appendHeaders({ c, headers: signedOut.value.headers });
    await c.var.resources.channels.publish({ channel: "context" });
    return jsonFromResult({ c, result: success({ value: undefined }) });
  });
