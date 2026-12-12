<!-- The foot of every page: what VHS is, its links, and at the very bottom
     the line every Veritable site ends with. Across the site's width, or
     under a doc's text, so it never runs under the sidebar. -->
<script setup lang="ts">
import { computed } from "vue";

type SiteFooterInput = { inColumn?: boolean };
const props = withDefaults(defineProps<SiteFooterInput>(), {
  inColumn: false,
});

// Its own width and padding across the site; in a doc's column, the column's.
const container = computed((): string => {
  if (props.inColumn) {
    return "";
  }
  return "mx-auto max-w-4xl px-4 md:px-6";
});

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
    <div :class="[container, 'pt-12 pb-16']">
      <p class="font-bold">VHS</p>
      <p class="text-zinc-500">
        Vue, Hono and Swift on Cloudflare. Open source, MIT licensed.
      </p>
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
    </div>
    <!-- The strip every Veritable site ends with, the same everywhere: above
         it is the site's own. -->
    <div class="border-t border-zinc-200 dark:border-zinc-800">
      <p :class="[container, 'py-6 text-zinc-500']">© 2026 Veritable</p>
    </div>
  </footer>
</template>
