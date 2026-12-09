<script setup lang="ts">
import { resultFromCall } from "@veritable/vhs/hono/client";
import type { Result } from "@veritable/vhs/result";
import { useSeo } from "@veritable/vhs/vue";
import { onMounted, ref } from "vue";
import { api } from "../api.ts";
import type { Song } from "../songs.ts";

// Rendered in the browser: it asks the API for the setlist.
definePage({ meta: { render: "spa" } });

useSeo({ title: "Rehearsal" });

const setlist = ref<Result<Array<Song>> | undefined>(undefined);
onMounted(async (): Promise<void> => {
  setlist.value = await resultFromCall({ call: api.songs.$get() });
});
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl">Rehearsal</h1>
    <p v-if="setlist === undefined">Loading the setlist…</p>
    <p v-else-if="!setlist.ok">{{ setlist.error.message }}</p>
    <ol v-else class="mt-4 list-decimal pl-6">
      <li v-for="song in setlist.value" :key="song.slug">{{ song.title }}</li>
    </ol>
    <RouterLink to="/" class="mt-6 block">Home</RouterLink>
  </main>
</template>
