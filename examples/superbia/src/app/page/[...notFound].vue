<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

// Built once as 404.html, which Cloudflare serves for unknown URLs.
definePage({
  meta: {
    paths: (): Array<string> => {
      return ["/404"];
    },
  },
});

useSeo({ title: "Not found" });
</script>

<template>
  <main class="space-y-2">
    <h1 class="text-2xl font-semibold">Not found</h1>
    <p class="text-neutral-600">No page lives here.</p>
  </main>
</template>
