---
description: Vue and Markdown pages, how they're built, and their SEO.
group: Build
order: 3
---

# Pages

A page is a `.vue` or `.md` file in a `page/` folder. Its path is its URL:

| File                              | URL             |
| --------------------------------- | --------------- |
| `src/app/page/index.vue`          | `/`             |
| `src/app/page/about.md`           | `/about`        |
| `src/domain/song/page/index.vue`  | `/song`         |
| `src/domain/song/page/[slug].vue` | `/song/:slug`   |
| `src/app/page/[...notFound].vue`  | everything else |

## Built or rendered in the browser

Every page is one of two kinds:

- **`ssg`**, the default: built to HTML when you run `pnpm vp build`. It
  loads fast, search engines read it, and it works before JavaScript starts.
- **`spa`**: an empty page that Vue fills in the browser. Use it for pages
  that only make sense for one person, like a rehearsal room you're in.

```vue
<script setup lang="ts">
definePage({ meta: { render: "spa" } });
</script>
```

To make every page `spa` by default, pass `vhs({ render: "spa" })`.

## Pages with a parameter

A built page with a parameter, like `/song/:slug`, needs to know which URLs
to build. List them in `meta.paths`:

```vue
<script setup lang="ts">
definePage({
  meta: {
    paths: () => ["/song/30-90", "/song/sunday"],
  },
});
</script>
```

An `spa` page with a parameter, like `/room/:id`, needs no list. Any id works.

## The 404 page

A catch-all page that lists `/404` becomes the site's 404:

```vue [src/app/page/[...notFound].vue]
<script setup lang="ts">
definePage({ meta: { paths: () => ["/404"] } });
</script>
```

## Titles and SEO

`useSeo` sets the page's title, description and share image:

```vue
<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({ title: "Sunday", description: "The diner on a Sunday morning." });
</script>
```

Call it in `app.vue` with `siteName` and `titleTemplate` for the defaults.
A page's own values win. Every built page also gets a canonical link, and
the build writes `sitemap.xml` and `robots.txt` from your `siteUrl`.

## Markdown pages

A `.md` page is for anything that's mostly words. Its `#` heading is its
title, and its frontmatter sets its description:

```md
---
description: How Superbia is made.
---

# About Superbia

See [Sunday](/song/sunday).
```

The title shows in the browser tab, in search results and in `meta.title`.
To use a shorter one there, set `title` in the frontmatter; the page still
shows its `#` heading.

- Links to your own pages don't reload the page. Links to other sites open
  in a new tab.
- Code blocks are highlighted when the page is built, so no highlighter is
  sent to the browser.
- Each `##`, `###` and `####` heading gets an id and links to itself.
- `::callout` renders your own `Callout` component, and `> [!NOTE]` renders
  your `Note` component.
- Every frontmatter field ends up in the route's `meta`. These docs build
  their sidebar from `title`, `group` and `order`.

A Markdown page renders as `<main>`. To put pages inside a sidebar or a
header, wrap `<RouterView />` in `app.vue` with your own component: plain
Vue, so it stays on screen while only the page changes. Its route's `meta`
holds the page's `title` and `headings`, each `##` as `{ id, text }`, so a
sidebar reads them from `useRoute().meta`. These docs list the headings
under the open page.

## Scrolling

Pages scroll the way a normal website does. A new page starts at the top,
back, forward and a refresh return to where you were, even on a page opened
at a `#heading`, and a link to `#a-heading` lands on that heading, below a
sticky header if there is one.
A link from `#a-heading` back to its page goes to the top.

To change that, pass your own `scrollBehavior` to `createApp`.

## Pages for AI readers

Every built page also has a Markdown copy at its URL plus `.md`:
`/song/sunday.md`. It holds the page's `<main>`, without buttons, forms,
icons or anything marked `data-no-md`. `/llms.txt` lists every copy.

## Under the hood

`pnpm vp build` starts a Worker in workerd, Cloudflare's runtime, and renders
every `ssg` page with your own code. Each one is saved as a plain file:
`/song/sunday` becomes `song/sunday.html`. Cloudflare serves those files
directly, with no code running.

`spa` pages all share one empty page, the shell. The build lists every `spa`
route, so when a URL has no file, the web Worker checks the list and sends
the shell for a match or the 404 page otherwise.

In the browser, Vue takes over a built page without redrawing it.
