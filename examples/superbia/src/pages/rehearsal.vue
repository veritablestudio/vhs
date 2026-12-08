<script setup lang="ts">
import { useSeo } from "@veritable/vhs/web";

// Rendered in the browser: a page with no reason to be built ahead.
definePage({ meta: { render: "spa" } });

useSeo({ title: "Rehearsal" });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl">Rehearsal</h1>
  </main>
</template>
