<script setup lang="ts">
import Button from "../../ui/component/Button.vue";
import CodeFrame from "../../ui/component/CodeFrame.vue";
import DocHeader from "../../ui/component/DocHeader.vue";
import SiteFooter from "../../ui/component/SiteFooter.vue";
import StackLine from "../../ui/component/StackLine.vue";

// One domain, as it sits in src/domain/: what you write, and what VHS writes.
const DOMAIN_FILES = [
  { name: "song/", note: "everything for songs" },
  { name: "  song.schema.ts", note: "its types" },
  { name: "  song.service.ts", note: "its logic" },
  { name: "  song.route.ts", note: "its Hono routes, at /api/song" },
  { name: "  song.client.ts", note: "generated" },
  { name: "  song.client.swift", note: "generated" },
  { name: "  page/index.vue", note: "the page, at /song" },
];

// The same call from both sides, as the generated clients spell it, each
// titled with the file it would sit in.
const CALLS = [
  {
    file: "src/domain/song/page/[slug].vue",
    code: 'const result = await song.read({ slug: "sunday" });',
  },
  {
    file: "SongView.swift",
    code: 'let result = await song.read(slug: "sunday")',
  },
];

// What works today; the rest is on the What's built page.
const FEATURES = [
  {
    title: "Pages",
    text: "Each Vue or Markdown file in a page folder becomes a URL. Pages are built to HTML, with SEO tags, a sitemap and a 404 page.",
  },
  {
    title: "Markdown copies",
    text: "Every page also has a plain Markdown version, so AI tools can read your site. There's an llms.txt too.",
  },
  {
    title: "Folder checks",
    text: "The build checks your folders and file names, and tells you how to fix anything out of place.",
  },
  {
    title: "Generated clients",
    text: "A TypeScript client and a Swift client for your API, regenerated every time you save.",
  },
  {
    title: "Loading data",
    text: "useQuery loads data into your pages, and loads it again after you change it.",
  },
  {
    title: "Database",
    text: "Postgres with Drizzle, connected through Hyperdrive. Migrations are built in, and each test gets its own database.",
  },
];
</script>

<!-- Read top to bottom, the same on a phone, across the site's width (4xl).
     Paragraphs stop sooner, at a doc's text width (2xl), so lines stay easy to
     read. The hero uses the type scale every page does: 4xl title, 16px
     intro, 24px between. -->
<template>
  <DocHeader />
  <main class="mx-auto max-w-4xl px-4 md:px-6">
    <section class="pt-12 pb-20 md:pt-20">
      <h1 class="text-4xl font-bold tracking-tight">
        Vue, Hono and Swift on Cloudflare
      </h1>
      <p class="mt-6 max-w-2xl text-zinc-700 dark:text-zinc-300">
        VHS is a toolkit for building a website, an API and an iOS app together.
        You write normal Vue, Hono and Swift. VHS generates the code that
        connects them and deploys everything to Cloudflare.
      </p>
      <div class="mt-8 flex flex-wrap gap-3">
        <Button variant="primary" size="lg" to="/doc/start">Get started</Button>
        <Button size="lg" to="/doc/status">What's built</Button>
      </div>
      <!-- A command like any other, so it copies. The $ is drawn by CSS, so
           Copy leaves it out and the paste just works. -->
      <CodeFrame copy class="mt-8">
        <p
          class="whitespace-nowrap before:mr-2 before:text-primary-ink before:content-['$']"
        >
          pnpm add @veritable/vhs<span
            class="blink ml-1 inline-block h-5 w-2 translate-y-1 bg-primary"
            aria-hidden="true"
          />
        </p>
      </CodeFrame>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold">
        Your pages and your app use the same API
      </h2>
      <p class="mt-3 max-w-2xl text-zinc-700 dark:text-zinc-300">
        You write your API routes once, in Hono. VHS reads them and generates a
        TypeScript client for your Vue pages and a Swift client for your iOS
        app. Change a route, and both clients update when you save.
      </p>
      <StackLine class="mt-10" />
      <div class="mt-10 grid gap-3">
        <CodeFrame
          v-for="call in CALLS"
          :key="call.file"
          :title="call.file"
          copy
        >
          <pre><code>{{ call.code }}</code></pre>
        </CodeFrame>
      </div>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold">Code is grouped by feature</h2>
      <p class="mt-3 max-w-2xl text-zinc-700 dark:text-zinc-300">
        Everything for songs lives in one folder: the types, the logic, the API
        routes and the page. You write four files, and VHS generates the two
        clients.
      </p>
      <CodeFrame title="src/domain/" class="mt-8">
        <!-- As wide as the longest line, so a narrow screen scrolls it. -->
        <div class="w-max min-w-full">
          <div
            v-for="file in DOMAIN_FILES"
            :key="file.name"
            class="flex justify-between gap-6 py-0.5 whitespace-pre"
          >
            <span>{{ file.name }}</span>
            <span class="text-zinc-500">{{ file.note }}</span>
          </div>
        </div>
      </CodeFrame>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold">What works today</h2>
      <dl class="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
        <div v-for="feature in FEATURES" :key="feature.title" class="py-5">
          <dt class="font-semibold">{{ feature.title }}</dt>
          <dd class="mt-1 max-w-2xl text-zinc-700 dark:text-zinc-300">
            {{ feature.text }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      class="flex flex-col items-start gap-6 border-t border-zinc-200 py-20 dark:border-zinc-800"
    >
      <div>
        <h2 class="text-2xl font-bold">Try it</h2>
        <p class="mt-3 max-w-2xl text-zinc-700 dark:text-zinc-300">
          A new app is eight files. The guide walks through each one.
        </p>
      </div>
      <Button variant="primary" size="lg" to="/doc/start">Get started</Button>
    </section>
  </main>
  <SiteFooter />
</template>
