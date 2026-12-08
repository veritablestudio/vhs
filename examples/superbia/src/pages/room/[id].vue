<script setup lang="ts">
import { useRoute } from "vue-router";

// A page for any room, rendered in the browser.
definePage({ meta: { render: "spa" } });

const route = useRoute("/room/[id]");
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl">Room {{ route.params.id }}</h1>
  </main>
</template>
