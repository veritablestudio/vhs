<!-- The foot of every page: links, the license, and VERITABLE spread across
     its width. -->
<script setup lang="ts">
const LETTERS = "VERITABLE©2026".split(""); // the name, then the year, one rhythm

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
      <div class="flex flex-col gap-6 sm:flex-row sm:justify-between">
        <div>
          <p class="font-bold">VHS</p>
          <p class="text-zinc-500">Vue, Hono and Swift on Cloudflare.</p>
        </div>
        <nav class="flex flex-wrap gap-x-6 gap-y-2 text-zinc-500">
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
      </div>
      <p class="mt-8 text-zinc-500">MIT licensed.</p>
    </div>
    <!-- VERITABLE in small letters, signed with the year, spread from the
         footer's left edge to its right, just above the bottom of the page. -->
    <p
      class="mx-auto flex max-w-2xl justify-between px-4 pb-3 font-medium text-zinc-400 md:px-6 dark:text-zinc-600"
      aria-label="© 2026 Veritable"
    >
      <span v-for="(letter, index) in LETTERS" :key="index" aria-hidden="true">
        {{ letter }}
      </span>
    </p>
  </footer>
</template>
