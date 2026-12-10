<script setup lang="ts">
import { Button } from "@ui-sdk/vue/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/vue/select";
import type { Result } from "@veritable/vhs/result";
import { useSeo } from "@veritable/vhs/vue";
import { computed, onMounted, ref } from "vue";
import { song } from "../song.client.ts";
import type { Song } from "../song.schema.ts";

// The setlist: built as HTML, then the songs load from the API.
useSeo({
  title: "Songs",
  description: "Every song in Superbia, in setlist order.",
});

const setlist = ref<Result<Array<Song>> | undefined>(undefined);
const opener = ref<string | undefined>(undefined);

// Asks the API for every song; the button stays pending until it answers.
async function loadSongs(): Promise<void> {
  setlist.value = await song.list();
}

const songs = computed((): Array<Song> => {
  if (setlist.value === undefined || !setlist.value.ok) {
    return [];
  }
  return setlist.value.value;
});

// The setlist with the picked opener moved to the top.
const setlistOrder = computed((): Array<Song> => {
  const first = songs.value.filter((each: Song): boolean => {
    return each.slug === opener.value;
  });
  const rest = songs.value.filter((each: Song): boolean => {
    return each.slug !== opener.value;
  });
  return [...first, ...rest];
});

onMounted(loadSongs);
</script>

<template>
  <main class="space-y-8">
    <h1 class="text-2xl font-semibold">Songs</h1>

    <p v-if="setlist === undefined">Loading the songs…</p>
    <p v-else-if="!setlist.ok">{{ setlist.error.message }}</p>
    <ol v-else class="list-decimal space-y-1 pl-6">
      <li
        v-for="each in setlistOrder"
        :key="each.slug"
        :class="{ 'font-semibold text-primary': each.slug === opener }"
      >
        <RouterLink :to="`/song/${each.slug}`" class="text-primary">{{
          each.title
        }}</RouterLink>
      </li>
    </ol>

    <Button
      class="rounded-md bg-primary px-3 py-1.5 text-white data-pending:opacity-60"
      @click="loadSongs"
    >
      <span data-show="idle">Reload the songs</span>
      <span data-show="pending">Loading…</span>
    </Button>

    <div data-no-md>
      <Select v-model="opener" placeholder="Pick a song">
        <SelectLabel class="block text-sm text-neutral-500"
          >Opening number</SelectLabel
        >
        <SelectTrigger class="mt-1 rounded-md border px-3 py-1.5">
          <SelectValue />
        </SelectTrigger>
        <SelectContent
          class="rounded-md border bg-white p-1 shadow dark:bg-neutral-900"
        >
          <SelectItem
            v-for="each in songs"
            :key="each.slug"
            :value="each.slug"
            class="rounded px-2 py-1 data-highlighted:bg-violet-100 dark:data-highlighted:bg-violet-950"
            >{{ each.title }}</SelectItem
          >
        </SelectContent>
      </Select>
      <p class="mt-1 text-sm text-neutral-500">It moves to the top.</p>
    </div>
  </main>
</template>

<style>
[data-slot="button"]:not([data-pending]) [data-show="pending"],
[data-slot="button"][data-pending] [data-show="idle"] {
  display: none;
}
</style>
