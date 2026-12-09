# VHS

A framework for realtime web and iOS apps.

Write Vue pages, a Hono API and Swift screens the way you already know how.
VHS prerenders the pages, generates typed clients for the web and iOS, and
ships to Cloudflare: a web Worker for the pages, and an API Worker for your code.

- **Pages**: Vue with file-based routes, styled with UI SDK and Tailwind.
  Each page is built to HTML (`ssg`, the default) or rendered in the browser
  (`spa`), with SEO tags, a sitemap and `robots.txt`.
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
      cloudflare.config.ts         the Workers: web (VHS's) and API (yours)
      src/
        app/                       the root domain, at /
          main.ts                  export default createApp({ app: App })
          app.vue                  the root component
          api.worker.ts            createServer({ routes }), when there's an API
          route.d.ts               generated: every page's URL, typed
          page/                    index.vue is /, [...path].vue the 404
        ui/
          ui.css                   @import "@veritable/vhs/ui.css"; @theme { ... }
        domain/
          song/                    everything about songs, at /song
            song.schema.ts         its types
            song.service.ts        its logic
            song.route.ts          its Hono routes, at /api/song
            song.client.ts         the typed client for those routes
            page/index.vue         /song

Each side works alone. `example/superbia` has both: a song domain whose API
lists songs, a page that loads them with UI SDK's Button and Select, a page
built per song, an `spa` page (`/rehearsal`), a dynamic `spa` route
(`/room/:id`) and a 404.
`example/web-only` is pages alone; `example/api-only` is an API alone.

### The layout rules

`vhs()` checks these and stops with every break and its fix:

- `src/` holds only `app/`, `ui/` and `domain/`.
- Every folder in `src/domain/` is a domain, singular, and nothing else is.
  A folder inside a domain is a nested domain: `song/setlist/` is
  `/song/setlist`.
- A domain's modules are `<domain>.<role>.ts`, the role one of `sql`,
  `schema`, `service`, `route`, `client`, `durable`, `util`, `test`.
- `page/` and `component/` hold views (`.vue`, later `.swift`), never code.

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
`vueRouter`, passed through to those plugins. An API alone is `vhs()`.
Pages come from `src/app/page/` and every domain's `page/`.

### src/app/main.ts, src/ui/ui.css and src/app/app.vue

    import { createApp } from "@veritable/vhs/vue";
    import App from "./app.vue";
    import "../ui/ui.css";

    export default createApp({ app: App });

    /* src/ui/ui.css */
    @import "@veritable/vhs/ui.css";
    @theme {
      --color-primary: var(--color-violet-700);
    }

`createApp({ app, setup, scrollBehavior })`. `setup({ app, router })` runs
before the app mounts: install Pinia or other plugins, add router guards.
`ui.css` sets up Tailwind with UI SDK's styles underneath your utilities.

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
`/song/:slug`, and `src/app/page/[...path].vue` catches everything else.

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
- Import UI SDK, Vue and Hono from their own packages; VHS exports only what
  it adds.

### A domain's routes, and the API Worker

    // src/domain/song/song.route.ts, mounted at /api/song
    import { jsonFromResult } from "@veritable/vhs/hono";
    import { Hono } from "hono";
    import { song } from "./song.service.ts";

    export default new Hono().get("/", (context) => {
      return jsonFromResult({ context, result: song.list() });
    });

    // src/app/api.worker.ts
    import { createServer } from "@veritable/vhs/hono";
    import { routes } from "virtual:vhs/routes";

    export default createServer({ routes });

`virtual:vhs/routes` is every domain's `<domain>.route.ts` with its path.
`createServer({ routes })` mounts each under `/api`. A thrown error becomes a
500 `internal` failure (logged, never shown), Hono's `HTTPException` becomes
the category for its status, and any unknown path is a 404 `notFound`.
Answers are never cached (`no-store`).

Durable Objects, cron and queue handlers are exported from
`src/app/api.worker.ts`, like in any Worker. Bindings are typed with
`new Hono<{ Bindings: Env }>()` and read from `context.env`.

### Calling the API from a page

    // src/domain/song/song.client.ts
    import { createApi } from "@veritable/vhs/client";
    import type songRoute from "./song.route.ts";

    const song = createApi<typeof songRoute>({ baseUrl: "/api/song" });
    export { song };

    // in a page
    const songs = await resultFromCall({ call: song.index.$get() });
    if (!songs.ok) {
      // songs.error.message
    }

`resultFromCall` never throws: network errors and bodies that aren't a
`Result` become failures too. A page imports only types from a route or
service, so server code never reaches the browser.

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

The web Worker is VHS's code: Cloudflare serves a built file first, `/api/*`
goes to the API Worker, and a path with no file gets the shell when it
matches an `spa` route, or `404.html` with a real 404.

### Commands

    vp dev                          every Worker in workerd, pages live
    vp build                        pages, the web Worker and the API Worker
    vp preview                      the built Workers in workerd
    cf deploy                       the web Worker and the built pages
    cf deploy --worker superbia-api the API Worker alone

### Dependencies an app installs

    pnpm add vue vue-router @unhead/vue @ui-sdk/vue @ui-sdk/core hono
    pnpm add -D vite-plus vite@npm:@voidzero-dev/vite-plus-core \
      @vitejs/plugin-vue tailwindcss @tailwindcss/vite typescript vue-tsc \
      @types/node @cloudflare/vite-plugin cf

VHS loads every plugin from the app's own `node_modules`, so an app always
has one copy of Vue, even with VHS linked from a folder. If UI SDK or
Tailwind is missing, `vp build` stops with the `pnpm add` line.

## How the build works

1. Cloudflare's Vite plugin builds the browser bundle and every Worker.
2. VHS starts its prerender Worker in workerd, asks it for every `ssg` path,
   and has it render each page with the app's own code, reaching the API
   Worker through a binding.
3. Each page is written as a flat file: `/song/sunday` becomes
   `song/sunday.html`, which Cloudflare serves at `/song/sunday`.
4. Static `spa` pages get the shell (the template with an empty app).
   `_vhs/spa.json` lists every `spa` route for the web Worker to match.
5. `404.html`, `sitemap.xml` and `robots.txt` are written.

In the browser, `createApp` hydrates a prerendered page and renders a shell
from scratch.

## Tapes

VHS is made of tapes, one folder each in `typescript/` (and later `swift/`).
An import path is named after its tape:

- `@veritable/vhs/result`: `Result`, `success`, `failure`, `AppError` with
  nine categories, and `responseFromResult` / `resultFromResponse` to send a
  `Result` over HTTP.
- `@veritable/vhs/client`: `createApi` and `resultFromCall`, for calling an
  API.
- `@veritable/vhs/hono`: `createServer` and `jsonFromResult`, for the API
  Worker.
- `@veritable/vhs/vue`: `createApp` and `useSeo`, for the web app.
- `@veritable/vhs/vite`: `vhs()`, the build, and the web Worker.
- `@veritable/vhs/ui.css`: Tailwind with UI SDK's layer.
- `@veritable/vhs/Welcome.vue`: the page a fresh app opens on.

## Develop

    pnpm install
    pnpm tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test

`vp test` also builds every example and checks its routes in workerd.
