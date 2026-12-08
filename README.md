# VHS

Building blocks for realtime apps on Cloudflare Durable Objects, in
TypeScript and Swift.

Install it once. Load only the tapes you need. Each tape is its own entry
point (a subpath export), so importing one never loads the others.

    pnpm add @veritable/vhs

    import { success, failure } from "@veritable/vhs/result"

## Tapes

- `result`: a call's outcome, a value or an `AppError`. Errors have a
  category, a code and a message, with defaults per category.
- `result/http`: turns a `Result` into an HTTP `Response` on the server, and
  back into a `Result` on the client.
- `web`: Vue sites and apps. Each page is prerendered to HTML (`ssg`) or
  rendered in the browser (`spa`), with SEO tags, a sitemap and Nuxt UI.
- `web/vite`: the `web()` Vite plugin that sets it all up.

More tapes (`server`, `realtime`, `ai`, `agent`) are coming. Each one is
extracted from a real app, not designed ahead of time.

## The web tape

    // vite.config.ts
    import { web } from "@veritable/vhs/web/vite";
    export default defineConfig({
      plugins: [web({ siteUrl: "https://superbia.example" })],
    });

    // src/main.ts
    import { createWebApp } from "@veritable/vhs/web";
    import App from "./app.vue";
    export const createApp = createWebApp({ app: App });

    <!-- src/pages/songs/[slug].vue -->
    <script setup lang="ts">
    definePage({ meta: { paths: () => ["/songs/30-90", "/songs/sunday"] } });
    useSeo({ title: "Songs" });
    </script>

- `web({ siteUrl, render })`: the UI is always Nuxt UI (with its Tailwind,
  Reka UI and motion-v) plus Comark's `<Markdown>`. `render` is the default
  for every page, `"ssg"` (default) or `"spa"`. Pass Nuxt UI's own options
  (like theme colors) through `nuxtUi`, and Vue's plugin options through
  `vue`.
- Pages live in `src/pages`. A page overrides the default with
  `definePage({ meta: { render: "spa" } })`. A dynamic `ssg` page lists its
  URLs in `meta.paths`. A catch-all page with `paths: () => ["/404"]` becomes
  `404.html`.
- `useSeo({ title, description, image, siteName, titleTemplate })` in
  `app.vue` sets the site's defaults; in a page, that page's values win.
- Build with `vite-ssg build`: the `ssg` pages become HTML files, plus
  `sitemap.xml` and `robots.txt`.
- Install alongside: `vue`, `vue-router`, `vite-ssg`, `@unhead/vue`,
  `@vitejs/plugin-vue`, `beasties`, `@nuxt/ui` and `@comark/vue`.

## Develop

    pnpm install
    pnpm tsc --noEmit
    pnpm vp lint
    pnpm vp fmt --check
    pnpm vp test
