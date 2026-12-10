<!-- The foot of every page: what VHS is, who makes it, its links, and
     VERITABLE spread across its width. -->
<script setup lang="ts">
const LETTERS = "VERITABLE".split("");

const LINKS = [
  { label: "Get started", to: "/doc/start" },
  { label: "What's built", to: "/doc/status" },
];

const OUTSIDE_LINKS = [
  { label: "GitHub", href: "https://github.com/veritablestudio/vhs" },
  { label: "npm", href: "https://www.npmjs.com/package/@veritable/vhs" },
];
</script>

<template>
  <footer data-no-md class="border-t border-zinc-200 dark:border-zinc-800">
    <div class="mx-auto max-w-2xl px-4 pt-12 pb-16 md:px-6">
      <p class="font-bold">VHS</p>
      <p class="text-zinc-500">Vue, Hono and Swift on Cloudflare.</p>
      <nav class="mt-8 flex flex-col items-start gap-2 text-zinc-500">
        <RouterLink
          v-for="link in LINKS"
          :key="link.to"
          :to="link.to"
          class="transition-colors hover:text-zinc-950 dark:hover:text-white"
        >
          {{ link.label }}
        </RouterLink>
        <a
          v-for="link in OUTSIDE_LINKS"
          :key="link.href"
          :href="link.href"
          class="transition-colors hover:text-zinc-950 dark:hover:text-white"
        >
          {{ link.label }}
        </a>
      </nav>
      <p class="mt-8 text-zinc-500">© 2026 Veritable Studio. MIT licensed.</p>
    </div>
    <!-- VERITABLE in small letters, spread from the footer's left edge to its
         right, just above the bottom of the page. -->
    <p
      class="mx-auto flex max-w-2xl justify-between px-4 pb-3 font-medium text-zinc-400 md:px-6 dark:text-zinc-600"
      aria-label="Veritable"
    >
      <span v-for="(letter, index) in LETTERS" :key="index" aria-hidden="true">
        {{ letter }}
      </span>
    </p>
  </footer>
</template>
