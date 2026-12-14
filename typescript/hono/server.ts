import {
  Hono,
  type Context,
  type MiddlewareHandler,
  type Next,
  type Schema,
} from "hono";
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
import { SOCKET_PATH } from "../client/realtime.ts";
import type { EmailSender } from "./email.ts";
import { personNameFromContext } from "./objects.ts";
import {
  objectsForRequest,
  resourcesMiddleware,
  type CreateAuth,
  type CreateAuthInput,
  type Resources,
} from "./resources.ts";

// How the API Worker builds a context, once per request: the app's
// contextFromRequest, with the app's own resources.
type ContextFromRequestInput<AppResources = Resources> = {
  request: Request;
  resources: AppResources;
};

// The context, and any headers reading it produced, like the cookie Better
// Auth sends when it extends a session. VHS puts them on the response.
type ContextResult<AppContext> = {
  context: AppContext;
  headers?: Headers;
};
type ContextFromRequest<AppContext, AppResources = Resources> = (
  input: ContextFromRequestInput<AppResources>,
) => ContextResult<AppContext> | Promise<ContextResult<AppContext>>;

// Puts every header from another source onto this request's response, the
// way a library hands them back: Better Auth's session cookies, its bearer
// token. Each Set-Cookie stays its own header.
type AppendHeadersInput = {
  c: Context; // Hono's own context: this request and its response
  headers: Headers;
};
function appendHeaders(input: AppendHeadersInput): void {
  for (const cookie of input.headers.getSetCookie()) {
    input.c.header("set-cookie", cookie, { append: true });
  }
  for (const [name, value] of input.headers) {
    if (name !== "set-cookie") {
      input.c.header(name, value, { append: true });
    }
  }
}

// Turns away writes a browser sends from another site, so a page elsewhere
// can't act with this site's cookies. Browsers name where a request comes
// from (Sec-Fetch-Site, or Origin in older ones); apps and scripts send
// neither and carry no cookies, so they pass.
function isCrossOrigin(c: Context): boolean {
  const site = c.req.header("sec-fetch-site");
  if (site !== undefined) {
    return site !== "same-origin" && site !== "none";
  }
  const origin = c.req.header("origin");
  if (origin === undefined) {
    return false;
  }
  return origin !== new URL(c.req.url).origin;
}

const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"];

async function crossOriginMiddleware(c: Context, next: Next): Promise<void> {
  if (!SAFE_METHODS.includes(c.req.method) && isCrossOrigin(c)) {
    throw new HTTPException(403, {
      message: "Requests from other sites can't change anything here.",
    });
  }
  await next();
}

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

// The category for an HTTP status: Hono's HTTPException, or a library's
// error, like Better Auth's, still answers a Result.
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
  contextFromRequest?: ContextFromRequest<AppContext, Resources>;
};
function contextMiddleware<AppContext>(
  input: ContextMiddlewareInput<AppContext>,
): MiddlewareHandler<ServerEnv> {
  return async (c, next): Promise<void> => {
    let context: unknown = {};
    if (input.contextFromRequest !== undefined) {
      const result = await input.contextFromRequest({
        request: c.req.raw,
        resources: c.var.resources,
      });
      context = result.context;
      if (result.headers !== undefined) {
        appendHeaders({ c, headers: result.headers });
      }
    }
    c.set("context", context);
    await next();
  };
}

// GET /api/context: who this is, as the browser and apps hold it.
function contextRoute(c: Context<ServerEnv>): Response {
  return jsonFromResult({ c, result: success({ value: c.var.context }) });
}

// GET /api/socket: the app's one socket, into the person's object. Pokes
// only, so anyone may open one; another site's page may not.
async function socketRoute(c: Context<ServerEnv>): Promise<Response> {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
    return jsonFromResult({
      c,
      result: failure({
        category: "badRequest",
        code: "expectedWebSocket",
        message: "This address only opens a WebSocket.",
      }),
    });
  }
  if (isCrossOrigin(c)) {
    return jsonFromResult({
      c,
      result: failure({ category: "forbidden", code: "crossOrigin" }),
    });
  }
  const objects = objectsForRequest({ c });
  if (objects === undefined) {
    return jsonFromResult({
      c,
      result: failure({ category: "unavailable", code: "noRealtime" }),
    });
  }
  const person = personNameFromContext({ context: c.var.context });
  return await objects.person({ name: person }).fetch(c.req.raw);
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

// The API Worker: request ids, writes from other sites turned away, each
// request's resources, the app's context, the app's own middleware, then
// /api/context, the socket at /api/socket, and each domain's routes under
// /api. Every error is a Result. It never serves pages.
type CreateServerInput<AppContext, Env, Auth> = {
  routes: Array<ApiRoute>;
  contextFromRequest?: ContextFromRequest<AppContext, Resources<Env, Auth>>;
  auth?: (input: CreateAuthInput<Env>) => Auth; // the app's createAuth
  email?: ServerEmail;
  middleware?: Array<MiddlewareHandler>; // after the context, before routes
};
function createServer<AppContext, Env = unknown, Auth = unknown>(
  input: CreateServerInput<AppContext, Env, Auth>,
): Hono<ServerEnv> {
  let emailFrom: EmailSender | undefined = undefined;
  if (input.email !== undefined) {
    emailFrom = input.email.from;
  }
  const app = new Hono<ServerEnv>();
  app.use(requestIdMiddleware);
  app.use(crossOriginMiddleware);
  app.use(
    resourcesMiddleware({
      emailFrom,
      createAuth: input.auth as CreateAuth | undefined, // env is the Worker's own
    }),
  );
  app.use(
    contextMiddleware({
      // the resources middleware built them from this app's env and auth
      contextFromRequest: input.contextFromRequest as
        | ContextFromRequest<AppContext, Resources>
        | undefined,
    }),
  );
  if (input.middleware !== undefined) {
    for (const middleware of input.middleware) {
      app.use(middleware);
    }
  }
  app.onError(errorHandler);
  app.notFound(notFoundHandler);

  app.get("/api/context", contextRoute);
  app.get(SOCKET_PATH, socketRoute);
  for (const route of input.routes) {
    app.route(`/api${route.path}`, route.route);
  }
  return app;
}

export {
  appendHeaders,
  categoryForStatus,
  createServer,
  jsonFromResult,
  type ApiRoute,
  type ContextFromRequest,
  type ContextFromRequestInput,
  type ContextResult,
};
