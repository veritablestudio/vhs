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
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl">Not found</h1>
    <RouterLink to="/">Go home</RouterLink>
  </main>
</template>
