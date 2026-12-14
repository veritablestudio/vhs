import {
  createServer,
  type ContextFromRequestInput,
  type ContextResult,
} from "@veritable/vhs/hono";
import { routes } from "virtual:vhs/routes";
import { createAuth } from "../domain/auth/auth.service.ts";
import { GUEST, type AppResources, type Context } from "./context.ts";

// Who's asking: the session's user, or a guest. Reading the session can
// extend it, so its headers (a fresh cookie) go back with the response.
async function contextFromRequest(
  input: ContextFromRequestInput<AppResources>,
): Promise<ContextResult<Context>> {
  const { headers, response: session } =
    await input.resources.auth.api.getSession({
      headers: input.request.headers,
      returnHeaders: true,
    });
  if (session === null) {
    return { context: GUEST, headers };
  }
  let role: "admin" | "member" = "member";
  if (session.user.role === "admin") {
    role = "admin";
  }
  const user = {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role,
  };
  return { context: { user }, headers };
}

// Realtime's two Durable Objects, which cloudflare.config.ts declares.
export { VhsChannel, VhsPerson } from "@veritable/vhs/hono/realtime";

// The API Worker: every domain's routes, each under /api/<domain>, the app's
// auth and context built once per request, and who its emails come from.
export default createServer({
  routes,
  auth: createAuth,
  email: { from: { email: "hello@superbia.example", name: "Superbia" } },
  contextFromRequest,
});
