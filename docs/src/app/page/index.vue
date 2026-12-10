<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import Button from "../../ui/component/Button.vue";
import DocHeader from "../../ui/component/DocHeader.vue";
import SiteFooter from "../../ui/component/SiteFooter.vue";
import StackLine from "../../ui/component/StackLine.vue";

useSeo({ title: "Vue, Hono and Swift on Cloudflare" });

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

// The same call from both sides, as the generated clients spell it.
const CALLS = [
  {
    where: "In a Vue page",
    code: 'const result = await song.read({ slug: "sunday" });',
  },
  {
    where: "In the iOS app",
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

<!-- One narrow column, read top to bottom, the same on a phone. -->
<template>
  <DocHeader />
  <main class="mx-auto max-w-2xl px-4 md:px-6">
    <section class="py-20 md:py-28">
      <h1 class="text-5xl font-bold tracking-tight md:text-6xl">
        Vue, Hono and Swift on Cloudflare
      </h1>
      <p class="mt-6 text-lg text-zinc-600 dark:text-zinc-400">
        VHS is a toolkit for building a website, an API and an iOS app together.
        You write normal Vue, Hono and Swift. VHS generates the code that
        connects them and deploys everything to Cloudflare.
      </p>
      <div class="mt-10 flex flex-wrap gap-3">
        <Button variant="primary" size="lg" to="/doc/start">Get started</Button>
        <Button size="lg" to="/doc/status">What's built</Button>
      </div>
      <p class="mt-8 font-mono text-zinc-500">
        <span class="text-primary-ink">$</span> pnpm add @veritable/vhs<span
          class="blink ml-1 inline-block h-5 w-2 translate-y-1 bg-primary"
          aria-hidden="true"
        />
      </p>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold tracking-tight">
        Your pages and your app use the same API
      </h2>
      <p class="mt-3 text-zinc-600 dark:text-zinc-400">
        You write your API routes once, in Hono. VHS reads them and generates a
        TypeScript client for your Vue pages and a Swift client for your iOS
        app. Change a route, and both clients update when you save.
      </p>
      <StackLine class="mt-10" />
      <div class="mt-10 grid gap-3">
        <!-- Like a docs code block: the card clips its corners, and the code
             scrolls edge to edge, so the scrollbar sits on the card's bottom. -->
        <div
          v-for="call in CALLS"
          :key="call.where"
          class="min-w-0 overflow-hidden rounded-3xl bg-zinc-100 dark:bg-zinc-900"
        >
          <p class="px-5 pt-4 text-zinc-500">{{ call.where }}</p>
          <pre
            class="code-scroll overflow-x-auto px-5 pt-1 pb-4 font-mono"
          ><code>{{ call.code }}</code></pre>
        </div>
      </div>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold tracking-tight">
        Code is grouped by feature
      </h2>
      <p class="mt-3 text-zinc-600 dark:text-zinc-400">
        Everything for songs lives in one folder: the types, the logic, the API
        routes and the page. You write four files, and VHS generates the two
        clients.
      </p>
      <div
        class="mt-8 min-w-0 overflow-hidden rounded-3xl bg-zinc-100 dark:bg-zinc-900"
      >
        <div class="code-scroll overflow-x-auto p-5 font-mono">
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
        </div>
      </div>
    </section>

    <section class="border-t border-zinc-200 py-16 dark:border-zinc-800">
      <h2 class="text-2xl font-bold tracking-tight">What works today</h2>
      <dl class="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
        <div v-for="feature in FEATURES" :key="feature.title" class="py-5">
          <dt class="font-semibold">{{ feature.title }}</dt>
          <dd class="mt-1 text-zinc-600 dark:text-zinc-400">
            {{ feature.text }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      class="flex flex-col items-start gap-6 border-t border-zinc-200 py-20 dark:border-zinc-800"
    >
      <div>
        <h2 class="text-2xl font-bold tracking-tight">Try it</h2>
        <p class="mt-3 text-zinc-600 dark:text-zinc-400">
          A new app is eight files. The guide walks through each one.
        </p>
      </div>
      <Button variant="primary" size="lg" to="/doc/start">Get started</Button>
    </section>
  </main>
  <SiteFooter />
</template>
