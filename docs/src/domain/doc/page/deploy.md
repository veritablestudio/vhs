---
title: Commands and deploy
description: Every command, shipping to Cloudflare, and your own domain.
group: Ship
order: 10
---

# Commands and deploy

## Commands

```bash
docker compose up -d             # the local Postgres
pnpm vp run migrate              # its tables
pnpm vp run seed                 # demo data, for dev only
pnpm vp dev                      # the app in workerd, live as you save
pnpm vp test                     # the tests, each file on its own database
pnpm vp build                    # every page, the web Worker and the API Worker
pnpm vp preview                  # the built app, run locally
pnpm vp exec cf deploy           # ship it to Cloudflare
```

## cloudflare.config.ts

An app with an API has two Workers. The web Worker is VHS's. The API Worker
is yours:

```ts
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
```

## Deploy

```bash
pnpm vp build
pnpm vp exec cf deploy                          # the web Worker and its pages
pnpm vp exec cf deploy --worker superbia-api    # the API Worker
```

The first time, `cf` asks you to log in to Cloudflare. After that, each
deploy uploads only the files that changed.

## Your domain

Add the domain to Cloudflare first, then list it on the web Worker:

```ts
worker: {
  name: "superbia-web",
  domains: ["superbia.example"],
  // ...
},
```

On the next deploy, Cloudflare adds the DNS record and the certificate.
Set the same address as `siteUrl` in `vite.config.ts`.

## www and other domains

Redirect `www.superbia.example`, or an old domain, in Cloudflare's dashboard,
not in your app:

1. In **DNS**, add an `AAAA` record for the name, pointing to `100::`, with
   the proxy on. It's a placeholder, so Cloudflare receives the traffic.
2. In **Rules → Redirect Rules**, add a rule sending that host to your
   domain, keeping the path, with a 301. For www, use the
   **Redirect from WWW to root** template.

Redirect Rules run before your Worker and before your files, cost nothing,
and catch every URL.

## Redirecting a path

To send one path somewhere else, add `public/_redirects`:

```text
/tickets     https://tickets.superbia.example        301
/tickets/*   https://tickets.superbia.example/:splat 301
```

Cloudflare reads it on deploy and redirects before your Worker runs.

## Under the hood

Cloudflare answers each request in this order:

1. **Redirect Rules**, for other domains.
2. **Built files**: every `ssg` page, CSS, fonts and images, served straight
   from Cloudflare's network with no code running.
3. **The web Worker**, only for `/api/*` and URLs with no file. It sends
   `/api/*` to the API Worker, and other URLs get the `spa` shell or the
   404 page.

Most visits never run any code, so pages are fast and Worker requests stay
low.
