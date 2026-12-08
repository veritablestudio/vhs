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

// A Result as Hono JSON with its category's status, typed for createApi.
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
  return input.context.json(
    input.result,
    status as ContentfulStatusCode, // every category status has a body
  ) as Response & TypedResponse<Result<Value>>;
}

// The category for a status, so Hono's HTTPException still answers a Result.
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

// A thrown error as a failure Result; unexpected ones are logged, not shown.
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

// What the server needs from the Worker: Cloudflare's built files.
type ServerBindings = { ASSETS: Assets };

// The Worker: api at /api, Result errors, and pages for unmatched paths.
type CreateServerInput<Api extends HonoEnv> = { api: Hono<Api> };
function createServer<Api extends HonoEnv>(
  input: CreateServerInput<Api>,
): Hono<{ Bindings: ServerBindings }> {
  const app = new Hono<{ Bindings: ServerBindings }>();
  app.use(requestId());
  app.onError((error: Error, context: Context): Response => {
    return errorResponse({ error, context });
  });

  app.route("/api", input.api); // its own routes win over the catch-all below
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
