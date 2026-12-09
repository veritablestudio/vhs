<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import type { Song } from "../song.schema.ts";
import { SONGS } from "../song.util.ts";

// One page per song, built at build time from the paths below.
definePage({
  meta: {
    paths: (): Array<string> => {
      return SONGS.map((each: Song): string => {
        return `/song/${each.slug}`;
      });
    },
  },
});

const route = useRoute("/song/[slug]");
const song = computed((): Song | undefined => {
  return SONGS.find((each: Song): boolean => {
    return each.slug === route.params.slug;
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
      <h1 class="text-2xl font-semibold">{{ song.title }}</h1>
      <p class="mt-4">{{ song.lyric }}</p>
    </template>
    <p v-else>No such song.</p>
    <RouterLink to="/song" class="mt-6 block text-primary"
      >Every song</RouterLink
    >
  </main>
</template>
