<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({ title: "Home" });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl font-semibold">Superbia</h1>
    <p class="mt-2 text-neutral-600">A musical about turning thirty.</p>
    <RouterLink to="/song" class="mt-6 block text-primary"
      >The songs</RouterLink
    >
  </main>
</template>
