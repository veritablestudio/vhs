<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({
  siteName: "VHS",
  titleTemplate: "%s · VHS",
  description:
    "Vue, Hono and Swift on Cloudflare: one toolkit for web, API and iOS apps.",
});
</script>

<template>
  <RouterView />
</template>
