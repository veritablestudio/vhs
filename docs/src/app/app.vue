<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import DocShell from "../ui/component/DocShell.vue";

useSeo({
  siteName: "VHS",
  titleTemplate: "%s · VHS",
  description:
    "Vue, Hono and Swift on Cloudflare: one toolkit for web, API and iOS apps.",
});

const route = useRoute();

// A doc page goes inside DocShell, which stays mounted from doc to doc; the
// home page and a missing page draw their own header. By the page's own
// route, the last one matched (the first is its folder, /doc), so /doc/typo
// (the not-found page) isn't a doc.
const isDoc = computed((): boolean => {
  const page = route.matched.at(-1);
  if (page === undefined) {
    return false;
  }
  return page.path.startsWith("/doc/");
});
</script>

<template>
  <DocShell v-if="isDoc"><RouterView /></DocShell>
  <RouterView v-else />
</template>
