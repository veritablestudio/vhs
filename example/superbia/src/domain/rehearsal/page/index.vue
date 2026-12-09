<script setup lang="ts">
import { resultFromCall } from "@veritable/vhs/client";
import type { Result } from "@veritable/vhs/result";
import { useSeo } from "@veritable/vhs/vue";
import { onMounted, ref } from "vue";
import { song } from "../../song/song.client.ts";
import type { Song } from "../../song/song.schema.ts";

// Rendered in the browser: the first request gets the shell.
definePage({ meta: { render: "spa" } });

useSeo({ title: "Rehearsal" });

const setlist = ref<Result<Array<Song>> | undefined>(undefined);
onMounted(async (): Promise<void> => {
  setlist.value = await resultFromCall({ call: song.index.$get() });
});
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl font-semibold">Rehearsal</h1>
    <p v-if="setlist === undefined">Loading the setlist…</p>
    <p v-else-if="!setlist.ok">{{ setlist.error.message }}</p>
    <ol v-else class="mt-4 list-decimal pl-6">
      <li v-for="each in setlist.value" :key="each.slug">{{ each.title }}</li>
    </ol>
    <RouterLink to="/" class="mt-6 block text-primary">Home</RouterLink>
  </main>
</template>
