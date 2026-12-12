---
description: Make a VHS app from nothing, run it, and ship it to Cloudflare.
group: Start
order: 1
---

# Get started

VHS is early: versions are `0.0.x`, and anything may change between them.
You need Node 24 or newer and pnpm.

## Make the app

```bash
mkdir my-app && cd my-app
pnpm init
```

pnpm runs a package's install script only if you allow it. Cloudflare's
runtime, workerd, needs its own to check its binary, so allow it first:

```yaml [pnpm-workspace.yaml]
allowBuilds:
  workerd: true
```

Then add VHS and the tools it builds with:

```bash
pnpm add @veritable/vhs vue vue-router @unhead/vue @ui-sdk/vue @ui-sdk/core
pnpm add -D vite-plus vite@npm:@voidzero-dev/vite-plus-core @vitejs/plugin-vue \
  tailwindcss @tailwindcss/vite typescript vue-tsc @types/node \
  @cloudflare/vite-plugin @cloudflare/workers-types cf
```

In `package.json`, set `"type": "module"`.

## Add the files

A web app is these eight files. Each one is a file you already know.

```ts [vite.config.ts]
import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [vhs({ siteUrl: "https://my-app.example" })],
});
```

```ts [cloudflare.config.ts]
import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "my-app",
    compatibilityDate: "2026-11-23",
    entrypoint: "@veritable/vhs/web.worker",
    assets: { runWorkerFirst: ["/api/*"] },
    env: { ASSETS: bindings.assets() },
  },
});
```

```html [index.html]
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>
```

```json [tsconfig.json]
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2024", "DOM"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,
    "types": ["vite/client", "node"]
  },
  "include": ["src", "vite.config.ts", "cloudflare.config.ts"]
}
```

```ts [src/app/main.ts]
import { createApp } from "@veritable/vhs/vue";
import App from "./app.vue";
import "../ui/ui.css";

export default createApp({ app: App });
```

```vue [src/app/app.vue]
<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({ siteName: "My app", titleTemplate: "%s · My app" });
</script>

<template>
  <RouterView />
</template>
```

```vue [src/app/page/index.vue]
<script setup lang="ts">
import Welcome from "@veritable/vhs/Welcome.vue";
import { useSeo } from "@veritable/vhs/vue";

useSeo({ title: "Home" });
</script>

<template>
  <Welcome />
</template>
```

```css [src/ui/ui.css]
@import "@veritable/vhs/ui.css";

@theme {
  --color-primary: var(--color-violet-700);
}
```

## Run it

```bash
pnpm vp dev       # the app in workerd, Cloudflare's runtime, at localhost:5173
pnpm vp build     # every page built to HTML, plus the Worker that serves them
pnpm vp preview   # the built Worker, run locally
```

Each file in `src/app/page/` is a page: `about.vue` is `/about`, and
`about.md` works too.

## Ship it

```bash
pnpm vp exec cf deploy
```

The first time, `cf` asks you to log in to Cloudflare.
