<script setup lang="ts">
import { useContext, useSeo } from "@veritable/vhs/vue";
import { isGuest, type Context } from "../context.ts";

useSeo({ title: "Home" });
const context = useContext<Context>();
</script>

<template>
  <main class="space-y-2">
    <h1 class="text-2xl font-semibold">Superbia</h1>
    <p class="text-neutral-600">A musical about turning thirty.</p>
    <p v-if="isGuest({ context })" class="text-sm text-neutral-500">
      You're browsing as a guest.
    </p>
    <p v-else class="text-sm text-neutral-500">Hi, {{ context.user?.name }}.</p>
  </main>
</template>
