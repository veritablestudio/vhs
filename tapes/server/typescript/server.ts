/// <reference types="vite/client" />
import { Hono, type Context, type Env as HonoEnv } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import type { TypedResponse } from "hono";
import {
  APP_ERROR_CATEGORIES,
  failure,
  type AppErrorCategory,
  type Result,
} from "../../result/typescript/index.ts";
import { pageResponse, type Assets } from "./pages.ts";

// A Result as Hono's JSON response, with the status its category maps to.
// Hono's typed client (createApi) reads the Result's type from it.
type JsonFromResultInput<Value> = {
  context: Context;
  result: Result<Value>;
};
function jsonFromResult<Value>(
  input: JsonFromResultInput<Value>,
): Response & TypedResponse<Result<Value>> {
  let status = 200;
  if (!input.result.ok) {
    status = APP_ERROR_CATEGORIES[input.result.error.category].status;
  }
  // Every category's status has a body, so ContentfulStatusCode is true.
  return input.context.json(
    input.result,
    status as ContentfulStatusCode,
  ) as Response & TypedResponse<Result<Value>>;
}

// The category for an HTTP status, so Hono's HTTPException (thrown by its
// validators and middleware) still answers with a Result.
type CategoryForStatusInput = { status: number };
function categoryForStatus(input: CategoryForStatusInput): AppErrorCategory {
  for (const category of Object.keys(
    APP_ERROR_CATEGORIES,
  ) as Array<AppErrorCategory>) {
    if (APP_ERROR_CATEGORIES[category].status === input.status) {
      return category;
    }
  }
  if (input.status >= 400 && input.status < 500) {
    return "badRequest";
  }
  return "internal";
}

// Any error thrown in a handler, as a failure Result. Unexpected errors are
// logged with the request's id, and the browser only sees a generic message.
type ErrorResponseInput = {
  error: Error;
  context: Context;
};
function errorResponse(input: ErrorResponseInput): Response {
  if (input.error instanceof HTTPException) {
    const category = categoryForStatus({ status: input.error.status });
    return jsonFromResult({
      context: input.context,
      result: failure({ category, message: input.error.message }),
    });
  }
  console.error(
    `Request ${input.context.get("requestId")} failed:`,
    input.error,
  );
  return jsonFromResult({
    context: input.context,
    result: failure({ category: "internal", code: "unexpected" }),
  });
}

// The bindings the server itself needs: Cloudflare's static files, so it
// can serve pages for paths the files don't cover.
type ServerBindings = { ASSETS: Assets };

// The Worker, for src/server.ts:
//   export default createServer({ api });
// api is a plain Hono app, mounted at /api. Errors and unknown /api paths
// answer with a failure Result. Other unknown paths get a page: the spa
// shell for spa routes, 404.html for anything else. Cloudflare serves the
// built files before the Worker runs, so only unmatched paths get here.
type CreateServerInput<Api extends HonoEnv> = { api: Hono<Api> };
function createServer<Api extends HonoEnv>(
  input: CreateServerInput<Api>,
): Hono<{ Bindings: ServerBindings }> {
  const app = new Hono<{ Bindings: ServerBindings }>();
  app.use(requestId());
  app.onError((error: Error, context: Context): Response => {
    return errorResponse({ error, context });
  });

  // Hono checks every route before notFound, so /api's own routes win.
  app.route("/api", input.api as unknown as Hono);
  app.all("/api/*", (context: Context): Response => {
    return jsonFromResult({
      context,
      result: failure({ category: "notFound", code: "noSuchRoute" }),
    });
  });

  app.notFound(
    async (
      context: Context<{ Bindings: ServerBindings }>,
    ): Promise<Response> => {
      return await pageResponse({
        url: context.req.url,
        assets: context.env.ASSETS,
        isDev: import.meta.env.DEV,
      });
    },
  );
  return app;
}

export { createServer, jsonFromResult, type ServerBindings };
