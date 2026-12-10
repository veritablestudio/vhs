import { Hono, type Context, type Schema } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import type { TypedResponse } from "hono";
import {
  APP_ERROR_CATEGORIES,
  failure,
  success,
  type AppErrorCategory,
  type Result,
} from "../result/index.ts";

// How the API Worker builds a context, once per request: the app's
// contextFromRequest in src/app/context.ts.
type ContextFromRequestInput = {
  request: Request;
  env: unknown;
};
type ContextFromRequest<AppContext> = (
  input: ContextFromRequestInput,
) => AppContext | Promise<AppContext>;

// A Result as Hono JSON with its category's status, typed so the client
// generator can read what each route answers.
// Never cached: a refetch after a write must see the write.
type JsonFromResultInput<Value> = {
  c: Context; // Hono's own context: this request and its response
  result: Result<Value>;
};
function jsonFromResult<Value>(
  input: JsonFromResultInput<Value>,
): Response & TypedResponse<Result<Value>> {
  let status = 200;
  if (!input.result.ok) {
    status = APP_ERROR_CATEGORIES[input.result.error.category].status;
  }
  return input.c.json(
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
  c: Context;
};
function errorResponse(input: ErrorResponseInput): Response {
  if (input.error instanceof HTTPException) {
    const category = categoryForStatus({ status: input.error.status });
    return jsonFromResult({
      c: input.c,
      result: failure({ category, message: input.error.message }),
    });
  }
  console.error(`Request ${input.c.get("requestId")} failed:`, input.error);
  return jsonFromResult({
    c: input.c,
    result: failure({ category: "internal", code: "unexpected" }),
  });
}

// One domain's routes and where they mount: song.route.ts at /song.
type ApiRoute = {
  path: string;
  // oxlint-disable-next-line typescript/no-explicit-any -- each domain declares its own env
  route: Hono<any, Schema, string>;
};

// The API Worker: the app's context for each request, each domain's routes
// under /api, and every error as a Result. It never serves pages.
// Without contextFromRequest, every request's context is {}.
type CreateServerInput<AppContext> = {
  routes: Array<ApiRoute>;
  contextFromRequest?: ContextFromRequest<AppContext>;
};
type ServerEnv = { Variables: { context: unknown } };
function createServer<AppContext>(
  input: CreateServerInput<AppContext>,
): Hono<ServerEnv> {
  const app = new Hono<ServerEnv>();
  app.use(requestId());
  app.use(async (c, next): Promise<void> => {
    let context: unknown = {};
    if (input.contextFromRequest !== undefined) {
      context = await input.contextFromRequest({
        request: c.req.raw,
        env: c.env,
      });
    }
    c.set("context", context);
    await next();
  });
  app.onError((error: Error, c: Context): Response => {
    return errorResponse({ error, c });
  });

  app.get("/api/context", (c) => {
    return jsonFromResult({ c, result: success({ value: c.var.context }) });
  }); // what the browser and apps hold as their context
  for (const route of input.routes) {
    app.route(`/api${route.path}`, route.route);
  }
  app.notFound((c: Context): Response => {
    return jsonFromResult({
      c,
      result: failure({ category: "notFound", code: "noSuchRoute" }),
    });
  });
  return app;
}

export {
  createServer,
  jsonFromResult,
  type ApiRoute,
  type ContextFromRequest,
  type ContextFromRequestInput,
};
