import { Hono, type Context, type MiddlewareHandler, type Schema } from "hono";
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
import type { EmailSender } from "./email.ts";
import { resourcesMiddleware, type Resources } from "./resources.ts";

// How the API Worker builds a context, once per request: the app's
// contextFromRequest in src/app/context.ts.
type ContextFromRequestInput = {
  request: Request;
  resources: Resources;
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

type ServerEnv = {
  Variables: {
    context: unknown;
    resources: Resources;
  };
};

// Gives each request an id, for logs and for errors a person reports.
const requestIdMiddleware = requestId();

// Builds the app's context once per request, for every route after it.
// Without contextFromRequest, every request's context is {}.
type ContextMiddlewareInput<AppContext> = {
  contextFromRequest?: ContextFromRequest<AppContext>;
};
function contextMiddleware<AppContext>(
  input: ContextMiddlewareInput<AppContext>,
): MiddlewareHandler<ServerEnv> {
  return async (c, next): Promise<void> => {
    let context: unknown = {};
    if (input.contextFromRequest !== undefined) {
      context = await input.contextFromRequest({
        request: c.req.raw,
        resources: c.var.resources,
      });
    }
    c.set("context", context);
    await next();
  };
}

// GET /api/context: who this is, as the browser and apps hold it.
function contextRoute(c: Context<ServerEnv>): Response {
  return jsonFromResult({ c, result: success({ value: c.var.context }) });
}

// Every thrown error, answered as a Result.
function errorHandler(error: Error, c: Context): Response {
  return errorResponse({ error, c });
}

// A path no route has, answered as a notFound Result.
function notFoundHandler(c: Context): Response {
  return jsonFromResult({
    c,
    result: failure({ category: "notFound", code: "noSuchRoute" }),
  });
}

// What the app's emails need: who they come from.
type ServerEmail = { from: EmailSender };

// The API Worker: request ids, each request's resources, the app's context,
// the app's own middleware, then each domain's routes under /api. Every
// error is a Result. It never serves pages.
type CreateServerInput<AppContext> = {
  routes: Array<ApiRoute>;
  contextFromRequest?: ContextFromRequest<AppContext>;
  email?: ServerEmail;
  middleware?: Array<MiddlewareHandler>; // after the context, before routes
};
function createServer<AppContext>(
  input: CreateServerInput<AppContext>,
): Hono<ServerEnv> {
  let emailFrom: EmailSender | undefined = undefined;
  if (input.email !== undefined) {
    emailFrom = input.email.from;
  }
  const app = new Hono<ServerEnv>();
  app.use(requestIdMiddleware);
  app.use(resourcesMiddleware({ emailFrom }));
  app.use(contextMiddleware({ contextFromRequest: input.contextFromRequest }));
  if (input.middleware !== undefined) {
    for (const middleware of input.middleware) {
      app.use(middleware);
    }
  }
  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  app.get("/api/context", contextRoute);
  for (const route of input.routes) {
    app.route(`/api${route.path}`, route.route);
  }
  return app;
}

export {
  createServer,
  jsonFromResult,
  type ApiRoute,
  type ContextFromRequest,
  type ContextFromRequestInput,
};
