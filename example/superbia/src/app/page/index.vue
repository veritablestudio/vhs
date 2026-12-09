<script setup lang="ts">
import { useContext, useSeo } from "@veritable/vhs/vue";
import { isGuest, type Context } from "../context.ts";

useSeo({ title: "Home" });
const context = useContext<Context>();
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl font-semibold">Superbia</h1>
    <p class="mt-2 text-neutral-600">A musical about turning thirty.</p>
    <p v-if="isGuest({ context })" class="mt-2 text-sm text-neutral-500">
      You're browsing as a guest.
    </p>
    <p v-else class="mt-2 text-sm text-neutral-500">
      Hi, {{ context.user?.name }}.
    </p>
    <nav class="mt-6 flex flex-col gap-2 text-primary">
      <RouterLink to="/song">The songs</RouterLink>
      <RouterLink to="/song/sunday">Sunday</RouterLink>
      <RouterLink to="/rehearsal">Rehearsal</RouterLink>
      <RouterLink to="/room/42">Room 42</RouterLink>
    </nav>
  </main>
</template>
