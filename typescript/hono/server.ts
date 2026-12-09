import { Hono, type Context, type Schema } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import type { TypedResponse } from "hono";
import {
  APP_ERROR_CATEGORIES,
  failure,
  type AppErrorCategory,
  type Result,
} from "../result/index.ts";

// A Result as Hono JSON with its category's status, typed for createApi.
// Never cached: a refetch after a write must see the write.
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
    { "cache-control": "no-store" },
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

// One domain's routes and where they mount: song.route.ts at /song.
type ApiRoute = {
  path: string;
  // oxlint-disable-next-line typescript/no-explicit-any -- each domain declares its own env
  route: Hono<any, Schema, string>;
};

// The API Worker: each domain's routes under /api, every error as a Result.
// It never serves pages; the web Worker does.
type CreateServerInput = { routes: Array<ApiRoute> };
function createServer(input: CreateServerInput): Hono {
  const app = new Hono();
  app.use(requestId());
  app.onError((error: Error, context: Context): Response => {
    return errorResponse({ error, context });
  });

  for (const route of input.routes) {
    app.route(`/api${route.path}`, route.route);
  }
  app.notFound((context: Context): Response => {
    return jsonFromResult({
      context,
      result: failure({ category: "notFound", code: "noSuchRoute" }),
    });
  });
  return app;
}

export { createServer, jsonFromResult, type ApiRoute };
