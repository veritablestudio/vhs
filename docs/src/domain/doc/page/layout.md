---
title: Layout
description: Where each file goes in a VHS app, and the rules the build checks.
group: Build
order: 2
---

# Layout

A VHS app is a few config files and a `src/` folder with three parts:
`app/`, `ui/` and `domain/`.

```text
my-app/
  index.html               fonts, favicon, meta
  vite.config.ts           plugins: [vhs({ siteUrl })]
  cloudflare.config.ts     the Workers
  Package.swift            only when there's an iOS app
  src/
    app/                   the whole app: its start, its root page, its API
      main.ts
      app.vue
      api.worker.ts
      context.ts
      page/
    ui/                    how it looks, shared by every page
      ui.css
      component/
      composable/
    domain/
      song/                everything about songs
        song.schema.ts
        song.service.ts
        song.route.ts
        page/index.vue
```

## app

`src/app/` holds what belongs to the whole app:

- `main.ts` starts the web app.
- `app.vue` is the root component.
- `api.worker.ts` starts the API, when there is one.
- `context.ts` says who is asking. See [The API](/doc/api).
- `page/` holds the pages at the top of the site: `index.vue` is `/`.

## ui

`src/ui/` holds what makes the app look and behave like itself:

- `ui.css` sets up Tailwind and your colors.
- `component/` holds shared components, like your `Button.vue`.
- `composable/` holds shared Vue logic, like a `useTheme()`.

## Domains

A domain is one idea in your app, like songs, rooms or rehearsals. Each one
is a folder in `src/domain/`, named in the singular, and holds everything
about that idea: its data, its logic, its API and its pages.

The folder name is the address. `src/domain/song/` answers at `/song` for
pages and `/api/song` for the API. There's no router config to keep in sync.

A domain's files are named `<domain>.<role>.ts`:

| File              | What it holds                             |
| ----------------- | ----------------------------------------- |
| `song.sql.ts`     | its database tables                       |
| `song.schema.ts`  | the shapes of its data, as Zod schemas    |
| `song.service.ts` | its logic: read, create, change           |
| `song.route.ts`   | its API routes                            |
| `song.client.ts`  | generated: the typed functions pages call |
| `song.util.ts`    | small logic both the server and pages use |
| `song.test.ts`    | its tests                                 |
| `page/`           | its pages                                 |

A folder inside a domain is a smaller domain: `song/setlist/` is
`/song/setlist`.

## The rules

`vhs()` checks the layout every time you build or save, and stops with each
problem and how to fix it:

- `src/` holds only `app/`, `ui/` and `domain/`.
- Every folder in `src/domain/` is a domain, singular, and nothing else is.
- A domain's files use one of the roles above.
- `page/` and `component/` hold views (`.vue` files), never logic.
- Pages and components reach a domain through its client and its util,
  never its service, sql or route files. Those run on the server.
- A schema imports only Zod and other schemas.
- A util imports only Zod, schemas and other utils, since both the server
  and the browser run it.
- A domain writes only to its own tables. It can read any.

In `pnpm vp dev`, a new domain works as soon as you save it, with no restart.
A broken rule is printed in the terminal.

## Under the hood

The rules aren't style advice. Each one keeps something from breaking:

- Pages can't import a service, because a service talks to the database, and
  that code would end up in the browser bundle.
- Schemas and utils run on both sides, so they can only import things that
  work on both sides.
- One domain writing to another's tables makes it hard to know who changed
  what. Reading is fine.
