<p align="center">
  <br />
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/logo-dark.png" />
    <img src=".github/logo-light.png" alt="vhs" height="60" />
  </picture>
  <br />
  <br />
</p>

# vhs

A framework for realtime web and iOS apps.

[Docs](https://vhs.blue) · [npm](https://www.npmjs.com/package/@veritable/vhs)

Write Vue pages, a Hono API and Swift screens the way you already know how.
vhs prerenders the pages, generates typed clients for the web and iOS, and
ships to Cloudflare: a web Worker for the pages, and an API Worker for your code.

- **Pages**: Vue or Markdown with file-based routes, styled with UI SDK and
  Tailwind. Each page is built to HTML (`ssg`, the default) or rendered in the
  browser (`spa`), with SEO tags, a sitemap and `robots.txt`, plus a Markdown
  copy and `llms.txt` for AI readers.
- **Domains**: an app is a set of folders, one per business idea. A domain's
  pages are its URLs and its routes are its API: `src/domain/song/` is
  `/song` and `/api/song`. No router config.
- **API**: plain Hono routes, one file per domain. Routes answer with a
  `Result`, and errors become `Result`s too.
- **Types end to end**: the browser calls the API through a typed client,
  and every call comes back as a `Result`.
- **No magic**: every seam is a file you already know (`index.html`,
  `src/app/main.ts`, `src/app/api.worker.ts`, `cloudflare.config.ts`,
  `vite.config.ts`).

## An app

    my-app/
      index.html                   fonts, favicon, meta; vhs() adds the script
      vite.config.ts               plugins: [vhs({ siteUrl })]
      cloudflare.config.ts         the Workers: web (vhs's) and API (yours)
      Package.swift                when there's Swift: every .swift file in src/
      src/
        app/                       the root domain, at /
          main.ts                  export default createApp({ app: App, context: GUEST })
          app.vue                  the root component
          api.worker.ts            createServer({ routes }), when there's an API
          context.ts               who is asking: the Context type, GUEST, role checks
          context.swift            the same in Swift, written by hand, checked by vhs
          route.d.ts               generated: every page's URL, typed
          page/                    index.vue is /, [...notFound].vue the 404
        ui/                        how it looks and behaves, beyond one page
          ui.css                   @import "@veritable/vhs/ui.css"; @theme { ... }
          component/               shared components: your Button.vue on UI SDK's
          composable/              shared Vue logic: useDocList(), useTheme()
        domain/
          song/                    everything about songs, at /song
            song.schema.ts         its types
            song.service.ts        its logic
            song.route.ts          its Hono routes, at /api/song
            song.client.ts         generated: song.list(), song.read({ slug }), and Song
            song.client.swift      generated: the same client in Swift, with Song as a struct
            song.util.ts           logic the server and pages share: slugFromTitle()
            page/index.vue         /song

Each side works alone. `examples/superbia` has both: a song domain whose API
lists songs, a page that loads them with UI SDK's Button and Select, a page
built per song, an `spa` page (`/rehearsal`), a dynamic `spa` route
(`/room/:id`) and a 404.
`examples/web-only` is pages alone; `examples/api-only` is an API alone.

### The layout rules

`vhs()` checks these and stops with every break and its fix:

- `src/` holds only `app/`, `ui/` and `domain/`.
- Every folder in `src/domain/` is a domain, singular, and nothing else is.
  A folder inside a domain is a nested domain: `song/setlist/` is
  `/song/setlist`.
- A domain's modules are `<domain>.<role>.ts`, the role one of `sql`,
  `schema`, `service`, `route`, `client`, `durable`, `util`, `test`.
- `page/` and `component/` hold views (`.vue`, later `.swift`), never code.
- Pages and components reach a domain through its client and its util,
  never its service, sql or route files.
- A schema imports only Zod and other schemas; a util imports only Zod,
  schemas and other utils, since the server and the pages both run it.

In `vp dev`, a new domain's pages and routes work as soon as you save them,
with no restart; a broken rule is printed in the terminal.

### vite.config.ts

    import { vhs } from "@veritable/vhs/vite";
    import { defineConfig } from "vite-plus";

    export default defineConfig({
      plugins: [vhs({ siteUrl: "https://superbia.example" })],
    });

Options: `siteUrl` (required with pages, for canonical URLs and the sitemap),
`render` (the default for every page, `"ssg"` or `"spa"`), and `vue`,
`vueRouter`, passed through to those plugins, and `markdown` (below). An API alone is `vhs()`.
Pages come from `src/app/page/` and every domain's `page/`.

### src/app/main.ts, src/ui/ui.css and src/app/app.vue

    import { createApp } from "@veritable/vhs/vue";
    import App from "./app.vue";
    import { GUEST } from "./context.ts";
    import "../ui/ui.css";

    export default createApp({ app: App, context: GUEST });

    /* src/ui/ui.css */
    @import "@veritable/vhs/ui.css";
    @theme {
      --color-primary: var(--color-violet-700);
    }

`createApp({ app, context, setup, scrollBehavior })`. `context` is who the
page starts as (see Context below). `setup({ app, router })` runs
before the app mounts: install Pinia or other plugins, add router guards.
`ui.css` sets up Tailwind. UI SDK's components come unstyled: wrap the ones
you use in `src/ui/component/` (a `Button.vue` around UI SDK's `Button`) and
style them with Tailwind classes on their `data-` states.

    <script setup lang="ts">
    import { useSeo } from "@veritable/vhs/vue";
    useSeo({ siteName: "Superbia", titleTemplate: "%s · Superbia" });
    </script>

    <template>
      <RouterView />
    </template>

### Pages

A `page/` folder's files are routes under its domain's URL:
`src/app/page/index.vue` is `/`, `src/domain/song/page/[slug].vue` is
`/song/:slug`, and `src/app/page/[...notFound].vue` catches everything else.

    <script setup lang="ts">
    import { useSeo } from "@veritable/vhs/vue";
    import { Button } from "@ui-sdk/vue/button";

    definePage({
      meta: {
        paths: () => ["/song/30-90", "/song/sunday"], // URLs to build
      },
    });
    useSeo({ title: "Sunday", description: "The diner on a Sunday." });
    </script>

- `definePage({ meta: { render: "spa" } })` renders a page in the browser.
- A dynamic `ssg` page must list its URLs in `meta.paths`.
- A catch-all page with `paths: () => ["/404"]` becomes `404.html`.
- `useSeo({ title, description, image, siteName, titleTemplate })` in
  `app.vue` sets the site's defaults; a page's own values win.
- Import UI SDK, Vue and Hono from their own packages; vhs exports only what
  it adds.

### Markdown pages

A page can be a `.md` file, for docs, posts, or anything mostly words. vhs
reads it with [Comark](https://comark.dev): standard Markdown, plus your own
components.

    ---
    title: About
    description: How Superbia is made.
    order: 1
    ---

    # About Superbia

    See [Sunday](/song/sunday).

    > [!NOTE]
    > Every song is on the cast album.

    ::callout{type="warning"}
    This is **Markdown** inside your own `Callout` component.
    ::

- `title`, `description` and `image` become its SEO tags, like `useSeo`.
- All of its frontmatter lands in the route's `meta`, so a docs or blog app
  can build its sidebar or index from `router.getRoutes()`, filtered by the
  domain's path (`/doc/`, `/post/`).
- Links inside the app are `RouterLink`s, so clicking one doesn't reload.
  Links to other sites open in a new tab, which screen readers announce.
- Headings get ids (`#the-setlist`), and code blocks are highlighted at build
  (Shiki, GitHub light and dark), so no highlighter ships to the browser.
- `::name` renders the component the app registered as `Name` (in
  `createApp`'s `setup`, `app.component("Callout", Callout)`). An alert like
  `> [!NOTE]` renders the app's `Note` component the same way, or a plain
  blockquote if there isn't one.
- It's wrapped in `<main>`. To put pages inside a sidebar or a header, wrap
  `<RouterView />` in `app.vue` with your own component: plain Vue, no
  layout option.
- Its route's `meta` holds its frontmatter, its `title` (the `#` heading,
  unless the frontmatter sets one) and its `headings` (each `##` as
  `{ id, text }`), so a sidebar reads them from `useRoute().meta`.
- More syntax comes from Comark's plugins: `vhs({ markdown: { plugins: [toc(),
  footnotes()] } })`.
- `render: spa` in the frontmatter works like `definePage`.

### Pages for AI readers

Every `ssg` page also gets a Markdown copy at its URL plus `.md`:
`/song/sunday.md` is the page's `<main>`, under its title and description.
Buttons, forms, `svg`, anything `aria-hidden` and anything marked
`data-no-md` are left out. A page with no `<main>` gets no copy, and the
build says so. `/llms.txt` lists every copy, with the site's name and summary
from the home page.

### A domain's routes, and the API Worker

    // src/domain/song/song.route.ts, mounted at /api/song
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
      .post("/", zValidator("json", SongCreateInput, badRequestOnInvalid), async (c) => {
        const result = await song.create({
          resources: c.var.resources,
          context: c.var.context,
          input: c.req.valid("json"),
        });
        return jsonFromResult({ c, result });
      });

    // src/app/api.worker.ts
    import { createServer } from "@veritable/vhs/hono";
    import { routes } from "virtual:vhs/routes";
    import { createAuth } from "../domain/auth/auth.service.ts";

    export default createServer({
      routes,
      auth: createAuth, // the app's Better Auth, as resources.auth
      contextFromRequest, // who is asking, once per request: { context, headers }
      middleware: [], // the app's own, after the context, before the routes
    });

A route only translates HTTP: it checks its input against the Zod schema
(a failure answers a `badRequest` Result), calls one service function, and
answers its `Result`.

`virtual:vhs/routes` is every domain's `<domain>.route.ts` with its path.
`createServer({ routes, contextFromRequest })` mounts each under `/api`. A thrown error becomes a
500 `internal` failure (logged, never shown), Hono's `HTTPException` becomes
the category for its status, and any unknown path is a 404 `notFound`. A
write a browser sends from another site is a 403. Answers are never cached
(`no-store`).

Durable Objects, cron and queue handlers are exported from
`src/app/api.worker.ts`, like in any Worker.

Services take `{ resources, context, input }`. `resources` is everything a
service uses that's set up once per request: `db` (Postgres), `email`,
`channels` (what a write changed), `auth` (the app's Better Auth, built on
first use) and `env` (the app's own Cloudflare bindings). A service calling
another passes it along.

### Auth

Sign-in is plain [Better Auth](https://www.better-auth.com), in the app's
own `src/domain/auth/`: `createAuth` (its config and plugins), `auth.sql.ts`
(its tables), and routes that sign in and out with an email code. Routes
put Better Auth's cookies on the response with `appendHeaders`, and publish
`context` so pages refetch who's signed in. Rate limits are Cloudflare's
binding, checked in the service: `resources.env.CODE_LIMIT.limit({ key })`.

### The database

Postgres, through Drizzle. Each request gets `resources.db`, opened only when
a query runs and closed after the response; in production it goes through
Hyperdrive, bound as `DB` in `cloudflare.config.ts`:

    env: {
      DB: bindings.hyperdrive({
        id: "<your Hyperdrive id>",
        dev: { connectionString: LOCAL_DATABASE_URL }, // locally, straight in
      }),
    },

A domain keeps its tables in `song.sql.ts` and its shapes in `song.schema.ts`
(Zod, written out; it imports only Zod and other schemas). A domain writes only its own tables; it may read
any. Both are checked on every build.

After a write commits, a service says what changed:

    resources.channels.publish({ channel: "song" }); // or "song/30-90", which tells "song" too

The response names those channels in a `vhs-channels` header, and the
browser refetches every answer on screen that listens to them. A generated
read listens to its domain (`song.list`) or its first path part
(`song.read` listens to `song/30-90`).

Locally, Postgres runs in Docker (OrbStack on a Mac): `docker compose up -d`
with the app's `compose.yaml`. Migrations are SQL in `db/`, written and run
by drizzle-kit: `pnpm vp exec drizzle-kit generate --name <what>` writes
one, and `pnpm vp run migrate` runs them.
They hold tables only, since they run in production too. Demo rows for dev
go in `seed.ts` (`pnpm vp run seed`), and each test adds the rows it needs.

Tests get the API on their own database:

    import { testServer } from "@veritable/vhs/hono/test";

    const api = await testServer({ server }); // server: src/app/api.worker.ts
    const response = await api.request({ path: "/api/song" });
    await api.close();

Tests run inside workerd, like production: under `vp test`, `vhs()` hands
Cloudflare's test plugin the API Worker's entrypoint, date, flags and
Hyperdrive bindings. Each run rebuilds a migrated template
(`superbia_test`), and each test file gets a copy of it
(`superbia_test_<id>`), dropped when it closes. Pass `vhs({ databaseUrl })`
in `vite.config.ts` to turn this on.

### Context

`src/app/context.ts` is the app's own answer to "who is asking": a `Context`
type, the `GUEST` everyone starts as, and role checks like `isAdmin`. vhs
only carries it around:

- The API Worker builds it once per request with `contextFromRequest`, and
  every route reads it as `c.var.context`. It returns `{ context, headers }`,
  and the headers (like a refreshed session cookie) go on the response.
- `GET /api/context` returns it, so the browser and apps hold the same thing.
- A page starts as `GUEST`, then `createApp` asks the API who this is.
  Components read it with `useContext<Context>()` from `@veritable/vhs/vue`,
  which refetches when a response publishes `context` and when the tab
  comes back.

### Calling the API from a page

vhs writes `<domain>.client.ts` from `<domain>.route.ts`, one function per
route, and rewrites it whenever the routes change:

    import { song } from "../song.client.ts";

    const songs = await song.list();
    if (!songs.ok) {
      // songs.error.message
    }
    const sunday = await song.read({ slug: "sunday" });

Each function is one `request()` from `@veritable/vhs`, with its
types written out: `song.read` takes `{ slug: string }` and answers
`Promise<Result<Song>>`, `Song` imported from `song.schema.ts`. Nothing in
the client comes from Hono, so it imports no server code, and a route
that changes shape changes its client on the next save.

A request never throws: network errors and bodies that aren't a `Result`
become failures too. In the browser it goes to the same site; anywhere
else, point it at the API once:

    import { configure } from "@veritable/vhs";

    configure({ baseUrl: "https://superbia.example" });

### Data on pages

A page that shows API data asks for it with `useQuery` from
`@veritable/vhs/vue`, passing the generated function itself:

    const { result, loading, refreshing, refresh } = useQuery({
      query: song.list,
    });
    const sunday = useQuery({ query: song.read, input: { slug: "sunday" } });

- On an `ssg` page the build waits for the answer, so the HTML (and its
  `.md` copy) holds the real songs. The answer is saved into the page, and
  the browser starts from it: nothing flickers while Vue takes over.
- Once the page is alive it asks again in the background, so a page built
  days ago shows today's songs a moment later.
- `loading` is true only when there's nothing to show yet: an `spa` page,
  or a click to a page the app hasn't loaded before. `refreshing` is true
  while a newer answer is coming for one already showing. Hide content
  while `loading`; while `refreshing`, show something small.
- Answers are kept by function and input, so coming back to a page shows
  the last answer while it refreshes.

### Swift

Add a `Package.swift` to the app (see `examples/superbia/Package.swift`) and
vhs writes the Swift side too, beside the TypeScript:

- `<domain>.client.swift`: the same functions, `await song.list()`, each
  returning `Result<Value, AppError>`, and every type those routes send, as
  `Codable` structs. Strings, numbers, booleans, arrays, records, `| null` and string
  unions translate; anything JSON can't carry (`Date`, `Map`, functions)
  stops the build, naming the route file that sent it.
- `src/app/context.swift` is written by hand, since it holds logic too
  (`isAdmin`). vhs checks its fields match `context.ts` on every build and
  prints the Swift to write when they don't.

Generated Swift is committed, like `route.d.ts`. In the app, point the
client at the API once, then call it from any screen:

    API.shared.configure(baseURL: URL(string: "https://superbia.example")!)

    let songs = await song.list()
    let context = await API.shared.context(as: Context.self)

### cloudflare.config.ts

    import { bindings, defineConfig, defineWorker } from "cf/config";

    export const api = defineWorker({
      name: "superbia-api",
      compatibilityDate: "2026-11-23",
      entrypoint: "./src/app/api.worker.ts",
    });

    export default defineConfig({
      worker: {
        name: "superbia-web",
        compatibilityDate: "2026-11-23",
        entrypoint: "@veritable/vhs/web.worker",
        assets: { runWorkerFirst: ["/api/*"] },
        env: {
          API: bindings.worker({ worker: api }),
          ASSETS: bindings.assets(),
        },
      },
    });

The web Worker is vhs's code: Cloudflare serves a built file first, `/api/*`
goes to the API Worker, and a path with no file gets the shell when it
matches an `spa` route, or `404.html` with a real 404.

### Commands

    docker compose up -d            the local Postgres
    pnpm vp run migrate             its tables, from db/ (drizzle-kit migrate)
    pnpm vp run seed                demo data, from seed.ts (dev only)
    pnpm vp dev                     every Worker in workerd, pages live
    pnpm vp test                    the tests, inside workerd, a database each
    pnpm vp build                   pages, the web Worker and the API Worker
    pnpm vp preview                 the built Workers in workerd
    cf deploy                       the web Worker and the built pages
    cf deploy --worker superbia-api the API Worker alone

### Dependencies an app installs

    pnpm add vue vue-router @unhead/vue @ui-sdk/vue @ui-sdk/core hono \
      drizzle-orm@1.0.0-rc.6 pg zod @hono/zod-validator
    pnpm add -D vite-plus vite@npm:@voidzero-dev/vite-plus-core \
      @vitejs/plugin-vue tailwindcss @tailwindcss/vite typescript vue-tsc \
      @types/node @cloudflare/vite-plugin cf drizzle-kit@1.0.0-rc.6 @types/pg \
      @cloudflare/vitest-plugin

vhs loads every plugin from the app's own `node_modules`, so an app always
has one copy of Vue, even with vhs linked from a folder. If UI SDK or
Tailwind is missing, `vp build` stops with the `pnpm add` line.

## How the build works

1. Cloudflare's Vite plugin builds the browser bundle and every Worker.
2. vhs starts its prerender Worker in workerd, asks it for every `ssg` path,
   and has it render each page with the app's own code, reaching the API
   Worker through a binding.
3. Each page is written as a flat file: `/song/sunday` becomes
   `song/sunday.html`, which Cloudflare serves at `/song/sunday`.
4. Static `spa` pages get the shell (the template with an empty app).
   `_vhs/spa.json` lists every `spa` route for the web Worker to match.
5. Each `ssg` page's `<main>` is written again as Markdown: `song/sunday.md`.
6. `404.html`, `sitemap.xml`, `robots.txt` and `llms.txt` are written.

In the browser, `createApp` hydrates a prerendered page and renders a shell
from scratch.

## Tapes

vhs is one toolkit you take whole. Inside, it's made of tapes, one folder
per idea, the same ideas in `typescript/` and `swift/`: `result`, `client`,
`store`, plus `hono`, `vue` and `vite`, which only TypeScript has. An app
imports by where its code runs:

- `@veritable/vhs`: what runs anywhere. `Result`, `success`, `failure`,
  `AppError` with nine categories, `responseFromResult` /
  `resultFromResponse`, and the client every generated client is built on:
  `request`, `segment`, `configure`, `requestContext`.
- `@veritable/vhs/hono`: `createServer` and `jsonFromResult`, for the API
  Worker.
- `@veritable/vhs/vue`: `createApp`, `useContext`, `useQuery` and `useSeo`,
  for the web app, plus `MarkdownPage`, which `.md` pages render through.
- `@veritable/vhs/vite`: `vhs()`, the build, and the web Worker.
- `@veritable/vhs/ui.css`: Tailwind, the pointer cursor on anything you can
  press, and dark-mode colors for code blocks.
- `@veritable/vhs/Welcome.vue`: the page a fresh app opens on.

In Swift, one module: `import VHS` gives `AppError` and its categories,
`API.shared` with `request` and `context(as:)`, and the generated clients'
helpers.

## Develop

    pnpm install
    docker compose -f examples/superbia/compose.yaml up -d
    pnpm vp -C examples/superbia run migrate
    pnpm vp -C examples/superbia run seed
    pnpm vp exec tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test
    swift test

`vp test` also builds every example and checks its routes in workerd.
`swift test` runs the Swift runtime's tests.
