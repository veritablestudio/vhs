# VHS

Vue and Hono, beautifully paired.

Write Vue pages and a Hono API the way you already know how. VHS prerenders
the pages, mounts the API next to them, types the calls between them, and
ships it all as one Cloudflare Worker.

- **Pages**: Vue with file-based routes, Nuxt UI and Comark's `<Markdown>`.
  Each page is built to HTML (`ssg`, the default) or rendered in the browser
  (`spa`), with SEO tags, a sitemap and `robots.txt`.
- **API**: a plain Hono app in `src/server.ts`, mounted at `/api`. Routes
  answer with a `Result`, and errors become `Result`s too.
- **Types end to end**: the browser calls the API through Hono's typed
  client, and every call comes back as a `Result`.
- **No magic**: every seam is a file you already know (`index.html`,
  `src/main.ts`, `src/server.ts`, `wrangler.jsonc`, `vite.config.ts`).

## An app

    my-app/
      index.html          plain Vite, with <div id="app"></div>
      vite.config.ts      plugins: [vhs({ siteUrl })]
      wrangler.jsonc      the Worker's name, main, and assets binding
      src/main.ts         export default createApp({ app: App })
      src/app.vue         the root component
      src/pages/          one .vue file per page
      src/server.ts       the API (optional: without it, a static site)

`examples/superbia` is a complete app: prerendered pages, a dynamic `ssg`
route, an `spa` page that calls the API, a dynamic `spa` route, and a 404.

### vite.config.ts

    import { vhs } from "@veritable/vhs/vite";
    import { defineConfig } from "vite-plus";

    export default defineConfig({
      plugins: [
        vhs({
          siteUrl: "https://superbia.example",
          nuxtUi: { ui: { colors: { primary: "violet", neutral: "mauve" } } },
        }),
      ],
    });

Options: `siteUrl` (required, for canonical URLs and the sitemap), `render`
(the default for every page, `"ssg"` or `"spa"`), and `nuxtUi`, `vue`,
`vueRouter`, passed through to those plugins.

### src/main.ts and src/app.vue

    import { createApp } from "@veritable/vhs/vue";
    import App from "./app.vue";
    import "./main.css"; // @import "tailwindcss"; @import "@nuxt/ui";

    export default createApp({ app: App });

`createApp({ app, setup, scrollBehavior })`. `setup({ app, router })` runs
before the app mounts: install Pinia or other plugins, add router guards.

    <script setup lang="ts">
    import { useSeo } from "@veritable/vhs/vue";
    useSeo({ siteName: "Superbia", titleTemplate: "%s · Superbia" });
    </script>

    <template>
      <UApp><RouterView /></UApp>
    </template>

### Pages

Files in `src/pages` are routes: `index.vue` is `/`, `songs/[slug].vue` is
`/songs/:slug`, `[...path].vue` catches everything else.

    <script setup lang="ts">
    import { useSeo } from "@veritable/vhs/vue";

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
- `<Markdown :value="text" />` renders markdown with Nuxt UI's prose styles.

### src/server.ts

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
`internal` failure (logged, never shown), Hono's `HTTPException` becomes
the category for its status, and an unknown `/api` path is a 404 `notFound`. Any other path that
no built file covers gets the shell for an `spa` route, or `404.html`.

Durable Objects, cron and queue handlers are exported from `src/server.ts`,
like in any Worker. Bindings are typed with `new Hono<{ Bindings: Env }>()`
and read from `context.env`.

### Calling the API from a page

    // src/api.ts
    import { createApi } from "@veritable/vhs/client";
    import type { Api } from "./server.ts";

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

### wrangler.jsonc

    {
      "name": "superbia",
      "compatibility_date": "2026-11-23",
      "main": "./src/server.ts",
      "assets": {
        "binding": "ASSETS",
        "run_worker_first": ["/api/*"]
      }
    }

The `ASSETS` binding lets the Worker serve the shell and `404.html`.
`run_worker_first` sends `/api` straight to the Worker; every other request
is a built file first.

### Commands

    vp dev        pages and the Worker together, the Worker in workerd
    vp build      dist/client (pages and assets) and dist/<name> (the Worker)
    vp preview    the built Worker in workerd
    wrangler deploy  the built Worker and pages (the build points it there)

### Dependencies an app installs

    pnpm add vue vue-router @unhead/vue @nuxt/ui @comark/vue hono
    pnpm add -D vite-plus vite@npm:@voidzero-dev/vite-plus-core \
      @vitejs/plugin-vue typescript vue-tsc @types/node \
      @cloudflare/vite-plugin wrangler

VHS loads every plugin from the app's own `node_modules`, so an app always
has one copy of Vue, even with VHS linked from a folder.

## How the build works

1. Vite builds the browser bundle; its `index.html` is the template.
2. Vite builds a server bundle of `src/main.ts` for Node.
3. Every `ssg` page is rendered to a flat file: `/songs/sunday` becomes
   `songs/sunday.html`, which Cloudflare serves at `/songs/sunday`.
4. Static `spa` pages get the shell (the template with an empty app).
   `_vhs/spa.json` lists every `spa` route for the Worker to match.
5. `404.html`, `sitemap.xml` and `robots.txt` are written.

In the browser, `createApp` hydrates a prerendered page and renders a shell
from scratch. Page changes use View Transitions where the browser has them.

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
- `@veritable/vhs/vite`: `vhs()`, the build.

## Develop

    pnpm install
    pnpm tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test

`vp test` also builds `examples/superbia` and checks every route in workerd.
