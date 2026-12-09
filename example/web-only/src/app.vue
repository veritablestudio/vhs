<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({
  siteName: "Boho Days",
  titleTemplate: "%s · Boho Days",
  description: "A rock monologue, before it was a musical.",
});
</script>

<template>
  <UApp>
    <RouterView />
  </UApp>
</template>
