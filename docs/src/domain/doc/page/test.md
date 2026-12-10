---
title: Tests
description: Test the API inside workerd, each file on its own database.
group: Build
order: 8
---

# Tests

Tests call your real API, running in workerd like production, on a database
of their own.

```ts
// src/domain/song/song.test.ts
import { testServer, type TestServer } from "@veritable/vhs/hono/test";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import server from "../../app/api.worker.ts";
import { songTable } from "./song.sql.ts";

let api: TestServer;
beforeAll(async () => {
  api = await testServer({ server });
  await api.db
    .insert(songTable)
    .values([
      { slug: "sunday", title: "Sunday", lyric: "The diner.", position: 1 },
    ]);
});
afterAll(async () => {
  await api.close();
});

it("reads a song by its slug", async () => {
  const response = await api.request({ path: "/api/song/sunday" });
  expect(await response.json()).toMatchObject({ ok: true });
});
```

Run them with:

```bash
pnpm vp test
```

## Set it up

Pass your local database to `vhs()`:

```ts
vhs({
  siteUrl: "https://superbia.example",
  databaseUrl: "postgres://postgres:postgres@localhost:5432/superbia",
});
```

## Each file starts empty

Every test file gets an empty, migrated database. It adds the rows it needs,
so tests never depend on each other or on seed data.

## Under the hood

Each run builds a template database, `superbia_test`, and runs your
migrations on it once. Each test file gets a copy of it, `superbia_test_<id>`,
which Postgres makes in a moment, and drops it when the file is done.

Under `vp test`, `vhs()` gives Cloudflare's test plugin your API Worker's
entry, its compatibility date and flags, and its Hyperdrive binding, so the
tests run with the same setup as production.
