<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({ title: "Home" });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl font-semibold">Superbia</h1>
    <p class="mt-2 text-neutral-600">A musical about turning thirty.</p>
    <nav class="mt-6 flex flex-col gap-2 text-primary">
      <RouterLink to="/song">The songs</RouterLink>
      <RouterLink to="/song/sunday">Sunday</RouterLink>
      <RouterLink to="/rehearsal">Rehearsal</RouterLink>
      <RouterLink to="/room/42">Room 42</RouterLink>
    </nav>
  </main>
</template>
