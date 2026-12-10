---
title: Database
description: Postgres through Drizzle and Hyperdrive, migrations, and seed data.
group: Build
order: 7
---

# Database

VHS uses Postgres, through [Drizzle](https://orm.drizzle.team). Locally it
runs in Docker. In production it runs on any Postgres host, reached through
Cloudflare's Hyperdrive.

## Tables

Each domain keeps its tables in its `.sql.ts` file:

```ts
// src/domain/song/song.sql.ts
import { integer, pgTable, text } from "drizzle-orm/pg-core";

const songTable = pgTable("song", {
  slug: text().primaryKey(),
  title: text().notNull(),
  lyric: text().notNull(),
  position: integer().notNull(),
});

export { songTable };
```

A domain writes only to its own tables. It can read any of them. The build
checks both.

## Shapes

The shapes the API takes and sends live in `.schema.ts`, written out with Zod.
They aren't generated from the tables, because what you store and what you
send are rarely the same:

```ts
// src/domain/song/song.schema.ts
const Song = z.object({
  slug: z.string(),
  title: z.string(),
  lyric: z.string(),
});
type Song = z.infer<typeof Song>;
```

## Using it

Every route gets `c.var.db` and passes it to the service:

```ts
const songs = await db
  .select()
  .from(songTable)
  .orderBy(asc(songTable.position));
```

## Locally

Add a `compose.yaml` with a Postgres service, then:

```bash
docker compose up -d             # start Postgres
pnpm vp run migrate              # create the tables
pnpm vp run seed                 # add demo rows, for dev only
```

## Migrations

Migrations are SQL files in `db/`, written by drizzle-kit from your tables:

```bash
pnpm vp exec drizzle-kit generate --name add-song-lyric
pnpm vp run migrate
```

They hold tables only, since they run in production too. Demo rows go in
`seed.ts`.

## In production

Bind Hyperdrive as `DB` in `cloudflare.config.ts`:

```ts
env: {
  DB: bindings.hyperdrive({
    id: "<your Hyperdrive id>",
    dev: { connectionString: LOCAL_DATABASE_URL },
  }),
},
```

## Under the hood

A connection opens only when a request runs its first query, and closes after
the response. Hyperdrive keeps a pool of connections near your database, so
opening one per request stays fast.
