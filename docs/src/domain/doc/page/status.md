---
description: What VHS does today, what's next, and what comes later.
group: Project
order: 99
---

# What's built

VHS is at `0.0.x`. It works end to end, and its shapes will still change.

## Done

- **Pages**: Vue or Markdown files as routes, built to HTML (`ssg`) or
  rendered in the browser (`spa`), with SEO tags, a sitemap and a 404.
- **Pages for AI readers**: a Markdown copy of every page, and `llms.txt`.
- **Domains**: one folder per idea, holding its pages, its API routes and its
  logic. The build checks the layout and says how to fix it.
- **The API**: Hono routes on a Cloudflare Worker, answering with `Result`.
- **Typed clients**: TypeScript and Swift clients, generated from the routes
  on every save.
- **Data on pages**: `useQuery`, which builds pages with real data and
  refetches when a write changes it.
- **The database**: Postgres through Drizzle and Hyperdrive, migrations, and
  tests that run in workerd on their own database.
- **Email**: plain-text email from the API through Cloudflare, printed
  locally and kept in tests.
- **Auth**: sign-in with an email code through plain Better Auth, who's
  signed in on every page, rate limits, and writes from other sites turned
  away.
- **Releases**: on npm as `@veritable/vhs`, built and signed by GitHub
  Actions.
- **These docs**: a page for each part, built with VHS.

## Next

- **Logging**: one structured event per request, with sampling and
  redaction.
- **Realtime**: pages that update the moment data changes, over a socket.
- **Security headers**: safe defaults for every page.
- **A starter**: `pnpm create vhs`.

## Later

HTML email, the Swift side's sign-in token and store and SwiftUI views, search in the docs, a
saved cache on devices, optimistic updates, background jobs, file storage and
push notifications.
