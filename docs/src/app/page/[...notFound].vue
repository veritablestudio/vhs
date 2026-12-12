<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import Button from "../../ui/component/Button.vue";
import DocHeader from "../../ui/component/DocHeader.vue";
import SiteFooter from "../../ui/component/SiteFooter.vue";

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
  <DocHeader />
  <main class="mx-auto max-w-4xl px-4 py-16 md:px-6">
    <h1 class="text-4xl font-bold">Not found</h1>
    <Button variant="primary" size="lg" to="/" class="mt-6">Go home</Button>
  </main>
  <SiteFooter />
</template>
