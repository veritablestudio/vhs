<script setup lang="ts">
import { useQuery, useSeo } from "@veritable/vhs/vue";
import { ref } from "vue";
import { song } from "../../song/song.client.ts";

// Rendered in the browser: the first request gets the shell.
definePage({ meta: { render: "spa" } });

useSeo({ title: "Rehearsal" });

// Nothing is built for this page, so it starts loading, then shows the
// setlist. Coming back to it shows the last setlist while it refreshes.
const { result, loading, refreshing } = useQuery({ query: song.list });

// Adding a song: the setlist refreshes here and in every other tab or
// browser showing it, because the write names the "song" channel.
const title = ref("");
const problem = ref<string | undefined>(undefined);
async function addSong(): Promise<void> {
  const added = await song.create({ title: title.value, lyric: "" });
  if (!added.ok) {
    problem.value = added.error.message;
    return;
  }
  problem.value = undefined;
  title.value = "";
}
</script>

<template>
  <main class="space-y-4">
    <h1 class="text-2xl font-semibold">
      Rehearsal
      <span v-if="refreshing" class="text-sm font-normal text-neutral-500"
        >updating…</span
      >
    </h1>
    <p v-if="loading">Loading the setlist…</p>
    <p v-else-if="result !== undefined && !result.ok">
      {{ result.error.message }}
    </p>
    <ol v-else-if="result !== undefined" class="list-decimal pl-6">
      <li v-for="each in result.value" :key="each.slug">{{ each.title }}</li>
    </ol>

    <form class="flex gap-2" @submit.prevent="addSong">
      <input
        v-model="title"
        aria-label="Song title"
        placeholder="Another song"
        required
        class="rounded-md border px-3 py-1.5"
      />
      <button class="rounded-md bg-primary px-3 py-1.5 text-white">Add</button>
    </form>
    <p v-if="problem !== undefined" class="text-red-600">{{ problem }}</p>
  </main>
</template>
