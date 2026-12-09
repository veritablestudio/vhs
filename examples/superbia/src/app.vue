<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({
  siteName: "Superbia",
  titleTemplate: "%s · Superbia",
  description: "A musical about turning thirty.",
});
</script>

<template>
  <UApp>
    <RouterView />
  </UApp>
</template>
