import type { MiddlewareHandler } from "hono";
import {
  CHANNELS_HEADER,
  channelsForRequest,
  channelsHeader,
  type ChannelsResource,
} from "./channels.ts";
import {
  afterResponse,
  databaseForRequest,
  type Database,
} from "./database.ts";
import {
  emailForRequest,
  type EmailResource,
  type EmailSender,
} from "./email.ts";

// What a service can use: Postgres, email, the realtime channels, the app's
// auth, and the app's own Cloudflare bindings. Built once per request; every
// route hands it to its service.
type Resources<Env = unknown, Auth = unknown> = {
  db: Database;
  email: EmailResource;
  channels: ChannelsResource;
  auth: Auth; // the app's Better Auth, from createServer({ auth })
  env: Env; // the Worker's bindings, as cloudflare.config.ts declares them
};

// What the app's auth is built from, once per request: every other resource
// (auth can't use itself), and the origin its links and cookies belong to.
type CreateAuthInput<Env = unknown> = {
  resources: Omit<Resources<Env>, "auth">;
  baseUrl: string; // "https://superbia.example": where this request came in
};
type CreateAuth = (input: CreateAuthInput) => unknown;

// A resource the app hasn't set up: any use says how to add it.
type MissingResourceInput = { message: string };
function missingResource<Value>(input: MissingResourceInput): Value {
  return new Proxy({} as object, {
    get: (): never => {
      throw new Error(input.message);
    },
  }) as Value;
}

const NO_DATABASE = missingResource<Database>({
  message:
    "This app has no database: add DB: bindings.hyperdrive() to the API Worker in cloudflare.config.ts.",
});

const NO_AUTH = missingResource<unknown>({
  message:
    "This app has no auth: pass createServer({ auth: createAuth }), with createAuth in src/domain/auth/auth.service.ts.",
});

// Builds each request's resources, for the context and every route after
// it. Auth is built the first time something uses it, then kept for the
// request. After the routes: names what was published, closes the database.
type ResourcesMiddlewareInput = {
  emailFrom: EmailSender | undefined;
  createAuth: CreateAuth | undefined;
};
function resourcesMiddleware(
  input: ResourcesMiddlewareInput,
): MiddlewareHandler<{ Variables: { resources: Resources } }> {
  return async (c, next): Promise<void> => {
    const database = databaseForRequest({ env: c.env });
    const requestChannels = channelsForRequest();
    let db = NO_DATABASE;
    if (database !== undefined) {
      db = database.db;
    }
    const others: Omit<Resources, "auth"> = {
      db,
      email: emailForRequest({ env: c.env, from: input.emailFrom }),
      channels: requestChannels.channels,
      env: c.env,
    };
    const createAuth = input.createAuth;
    const baseUrl = new URL(c.req.url).origin;
    let auth: unknown = undefined;
    const resources: Resources = {
      ...others,
      get auth(): unknown {
        if (createAuth === undefined) {
          return NO_AUTH;
        }
        if (auth === undefined) {
          auth = createAuth({ resources: others, baseUrl });
        }
        return auth;
      },
    };
    c.set("resources", resources);
    try {
      await next();
      const header = channelsHeader({ published: requestChannels.published });
      if (header !== undefined) {
        c.header(CHANNELS_HEADER, header);
      }
    } finally {
      if (database !== undefined) {
        await afterResponse({ c, promise: database.close() });
      }
    }
  };
}

export {
  resourcesMiddleware,
  type CreateAuth,
  type CreateAuthInput,
  type Resources,
};
