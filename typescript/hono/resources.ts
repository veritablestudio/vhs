import type { Context, Next } from "hono";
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

// Everything outside a service's own code that it can use: Postgres, email,
// the realtime channels, and the app's own Cloudflare bindings. Built once
// per request; every route hands it to its service.
type Resources<Env = unknown> = {
  db: Database;
  email: EmailResource;
  channels: ChannelsResource;
  env: Env; // the Worker's bindings, as cloudflare.config.ts declares them
};

// The database, or how to add one, when the Worker has no DB binding.
const NO_DATABASE = new Proxy({} as Database, {
  get: (): never => {
    throw new Error(
      "This app has no database: add DB: bindings.hyperdrive() to the API Worker in cloudflare.config.ts.",
    );
  },
});

// Builds each request's resources, for the context and every route after
// it. After the routes: names what was published, then closes the database.
type ResourcesMiddlewareInput = { emailFrom: EmailSender | undefined };
function resourcesMiddleware(
  input: ResourcesMiddlewareInput,
): (c: Context, next: Next) => Promise<void> {
  return async (c, next): Promise<void> => {
    const database = databaseForRequest({ env: c.env });
    const requestChannels = channelsForRequest();
    let db = NO_DATABASE;
    if (database !== undefined) {
      db = database.db;
    }
    const resources: Resources = {
      db,
      email: emailForRequest({ env: c.env, from: input.emailFrom }),
      channels: requestChannels.channels,
      env: c.env,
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

export { resourcesMiddleware, type Resources };
