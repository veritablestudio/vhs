---
description: Hono routes per domain, services, Result, and who is asking.
group: Build
order: 4
---

# The API

The API is plain [Hono](https://hono.dev), running on its own Cloudflare
Worker. Each domain has one route file, mounted under `/api` at the domain's
name.

## A route file

```ts [src/domain/song/song.route.ts]
// Served at /api/song
import { zValidator } from "@hono/zod-validator";
import { badRequestOnInvalid, jsonFromResult } from "@veritable/vhs/hono";
import { Hono } from "hono";
import { SongCreateInput } from "./song.schema.ts";
import { song } from "./song.service.ts";

export default new Hono()
  .get("/:slug", async (c) => {
    const result = await song.read({
      resources: c.var.resources,
      context: c.var.context,
      input: { slug: c.req.param("slug") },
    });
    return jsonFromResult({ c, result });
  })
  .post(
    "/",
    zValidator("json", SongCreateInput, badRequestOnInvalid),
    async (c) => {
      const result = await song.create({
        resources: c.var.resources,
        context: c.var.context,
        input: c.req.valid("json"),
      });
      return jsonFromResult({ c, result });
    },
  );
```

A route only deals with HTTP. It checks the input against a schema, calls one
service function, and sends back what that function returns.

## Services

A service is where the logic lives. Each function takes what it can use, who
is asking, and its input, and returns a `Result`:

```ts [src/domain/song/song.service.ts]
async function read({
  resources,
  input,
}: ServiceInput<SongReadInput>): Promise<Result<Song>> {
  const found = await resources.db
    .select()
    .from(songTable)
    .where(eq(songTable.slug, input.slug));
  if (found[0] === undefined) {
    return failure({ category: "notFound", code: "songNotFound" });
  }
  return success({ value: found[0] });
}
```

## Resources

`resources` is everything a service uses that's set up once per request.
VHS builds it, and every route hands it to its service:

| Resource             | What it is                                        |
| -------------------- | ------------------------------------------------- |
| `resources.db`       | [Postgres](/doc/database), through Drizzle        |
| `resources.email`    | [Email](/doc/email), sent through Cloudflare      |
| `resources.channels` | Where a write says [what it changed](/doc/data)   |
| `resources.auth`     | Your [Better Auth](/doc/auth), built on first use |
| `resources.env`      | Your own Cloudflare bindings, like KV or R2       |

A service that calls another service passes `resources` along.

## Result

Every answer is a `Result`: either `{ ok: true, value }` or
`{ ok: false, error }`. An error has a `category`, which picks the HTTP
status, a `code` your app can check, and a `message` a person can read.

| Category          | Status |
| ----------------- | ------ |
| `badRequest`      | 400    |
| `unauthorized`    | 401    |
| `paymentRequired` | 402    |
| `forbidden`       | 403    |
| `notFound`        | 404    |
| `conflict`        | 409    |
| `rateLimited`     | 429    |
| `internal`        | 500    |
| `unavailable`     | 503    |

Errors are values, not thrown exceptions, so the type system makes every
caller handle them.

## The API Worker

```ts [src/app/api.worker.ts]
import { createServer } from "@veritable/vhs/hono";
import { routes } from "virtual:vhs/routes";
import { GUEST } from "./context.ts";

export default createServer({
  routes,
  contextFromRequest: () => {
    return { context: GUEST };
  },
});
```

`routes` is every domain's route file, found for you. Durable Objects, cron
and queue handlers are exported from this file too, like in any Worker.

## Who is asking

`src/app/context.ts` is your app's answer to "who is asking": a `Context`
type, the `GUEST` everyone starts as, and checks like `isAdmin`. VHS only
carries it around:

- `contextFromRequest` builds it once per request, and every route reads it
  as `c.var.context`. It returns `{ context, headers }`: any headers, like
  the cookie Better Auth sends when it extends a session, go on the
  response. See [Auth](/doc/auth).
- `GET /api/context` returns it, so pages and the iOS app hold the same one.
- Pages read it with `useContext()` from `@veritable/vhs/vue`. It refetches
  when a response publishes the `context` channel, and when the tab comes
  back into view.

## Under the hood

`createServer` mounts each route file under `/api`, builds the context, and
opens a database connection only when a query runs. Anything that goes wrong
still answers with a `Result`:

- A thrown error becomes a 500 `internal`. It's logged, and its details are
  never sent to the browser.
- Hono's `HTTPException` becomes the category for its status.
- An unknown path is a 404 `notFound`.
- A write a browser sends from another site is a 403 `forbidden`, so a page
  elsewhere can't act with your cookies.

Answers are never cached, so a page always gets the current data.
