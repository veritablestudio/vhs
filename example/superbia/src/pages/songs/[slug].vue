<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { songs, type Song } from "../../songs.ts";

// One page per song, built at build time.
definePage({
  meta: {
    paths: (): Array<string> => {
      return ["/songs/30-90", "/songs/sunday", "/songs/boho-days"];
    },
  },
});

const route = useRoute("/songs/[slug]");
const song = computed((): Song | undefined => {
  return songs.find((candidate: Song): boolean => {
    return candidate.slug === route.params.slug;
  });
});

let title = "Song";
if (song.value !== undefined) {
  title = song.value.title;
}
useSeo({ title });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <template v-if="song !== undefined">
      <h1 class="text-2xl">{{ song.title }}</h1>
      <p class="mt-4">{{ song.lyric }}</p>
    </template>
    <p v-else>No such song.</p>
  </main>
</template>
