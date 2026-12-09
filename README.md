# VHS

Vue and Hono, beautifully paired.

Write Vue pages and a Hono API the way you already know how. VHS prerenders
the pages, types the calls between them, and ships both to Cloudflare: a web
Worker for the pages, and an API Worker for your code.

- **Pages**: Vue with file-based routes, styled with UI SDK and Tailwind.
  Each page is built to HTML (`ssg`, the default) or rendered in the browser
  (`spa`), with SEO tags, a sitemap and `robots.txt`.
- **API**: a plain Hono app, mounted at `/api`. Routes answer with a
  `Result`, and errors become `Result`s too.
- **Types end to end**: the browser calls the API through a typed client,
  and every call comes back as a `Result`.
- **No magic**: every seam is a file you already know (`index.html`,
  `src/main.ts`, `src/api.worker.ts`, `cloudflare.config.ts`,
  `vite.config.ts`).

## An app

    my-app/
      index.html             plain Vite, with <div id="app"></div>
      vite.config.ts         plugins: [vhs({ siteUrl })]
      cloudflare.config.ts   the Workers: web (VHS's) and API (yours)
      src/main.ts            export default createApp({ app: App })
      src/main.css           @import "@veritable/vhs/ui.css"
      src/app.vue            the root component
      src/pages/             one .vue file per page
      src/api.worker.ts      the API (optional: without it, a static site)

Each side works alone. `example/superbia` has both: prerendered pages, a
dynamic `ssg` route, an `spa` page that calls the API, a dynamic `spa` route,
a UI SDK page and a 404. `example/web-only` is pages alone;
`example/api-only` is an API alone.

### vite.config.ts

    import { vhs } from "@veritable/vhs/vite";
    import { defineConfig } from "vite-plus";

    export default defineConfig({
      plugins: [vhs({ siteUrl: "https://superbia.example" })],
    });

Options: `siteUrl` (required with pages, for canonical URLs and the sitemap),
`render` (the default for every page, `"ssg"` or `"spa"`), and `vue`,
`vueRouter`, passed through to those plugins. An API alone is `vhs()`.

### src/main.ts, src/main.css and src/app.vue

    import { createApp } from "@veritable/vhs/vue";
    import App from "./app.vue";
    import "./main.css";

    export default createApp({ app: App });

    /* src/main.css */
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

Files in `src/pages` are routes: `index.vue` is `/`, `songs/[slug].vue` is
`/songs/:slug`, `[...path].vue` catches everything else.

    <script setup lang="ts">
    import { useSeo } from "@veritable/vhs/vue";
    import { Button } from "@ui-sdk/vue/button";

    definePage({
      meta: {
        paths: () => ["/songs/30-90", "/songs/sunday"], // URLs to build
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

### src/api.worker.ts

    import { createServer, jsonFromResult } from "@veritable/vhs/hono";
    import { failure, success } from "@veritable/vhs/result";
    import { Hono } from "hono";

    const api = new Hono().get("/songs/:slug", (context) => {
      const song = findSong({ slug: context.req.param("slug") });
      if (song === undefined) {
        return jsonFromResult({
          context,
          result: failure({ category: "notFound", code: "songNotFound" }),
        });
      }
      return jsonFromResult({ context, result: success({ value: song }) });
    });

    type Api = typeof api;

    export default createServer({ api });
    export { type Api };

`createServer({ api })` mounts `api` at `/api`. A thrown error becomes a 500
`internal` failure (logged, never shown), Hono's `HTTPException` becomes the
category for its status, and any unknown path is a 404 `notFound`. Answers
are never cached (`no-store`).

Durable Objects, cron and queue handlers are exported from
`src/api.worker.ts`, like in any Worker. Bindings are typed with
`new Hono<{ Bindings: Env }>()` and read from `context.env`.

### Calling the API from a page

    // src/api.ts
    import { createApi } from "@veritable/vhs/client";
    import type { Api } from "./api.worker.ts";

    const api = createApi<Api>();
    export { api };

    // in a page
    const song = await resultFromCall({
      call: api.songs[":slug"].$get({ param: { slug: "sunday" } }),
    });
    if (!song.ok) {
      // song.error.message
    }

`resultFromCall` never throws: network errors and bodies that aren't a
`Result` become failures too.

### cloudflare.config.ts

    import { bindings, defineConfig, defineWorker } from "cf/config";

    export const api = defineWorker({
      name: "superbia-api",
      compatibilityDate: "2026-11-23",
      entrypoint: "./src/api.worker.ts",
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
3. Each page is written as a flat file: `/songs/sunday` becomes
   `songs/sunday.html`, which Cloudflare serves at `/songs/sunday`.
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
