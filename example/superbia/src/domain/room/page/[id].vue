<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { useRoute } from "vue-router";

// A page for any room, rendered in the browser.
definePage({ meta: { render: "spa" } });

const route = useRoute("/room/[id]");
useSeo({ title: "Room" });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl font-semibold">Room {{ route.params.id }}</h1>
    <RouterLink to="/" class="mt-6 block text-primary">Home</RouterLink>
  </main>
</template>
