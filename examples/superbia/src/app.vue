<script setup lang="ts">
import { useSeo } from "@veritable/vhs/web";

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
