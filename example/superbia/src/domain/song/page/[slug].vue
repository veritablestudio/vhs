<script setup lang="ts">
import { useQuery, useSeo } from "@veritable/vhs/vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { song, type Song } from "../song.client.ts";

// One page per song, built at build time: the API lists the songs, and each
// page loads its own while it's built.
definePage({
  meta: {
    paths: async (): Promise<Array<string>> => {
      const result = await song.list();
      if (!result.ok) {
        throw new Error(`Couldn't list the songs: ${result.error.message}`);
      }
      return result.value.map((each: Song): string => {
        return `/song/${each.slug}`;
      });
    },
  },
});

const route = useRoute("/song/[slug]");
const { result, loading } = useQuery({
  query: song.read,
  input: { slug: route.params.slug },
});
const found = computed((): Song | undefined => {
  if (result.value === undefined || !result.value.ok) {
    return undefined;
  }
  return result.value.value;
});

useSeo({
  title: (): string => {
    if (found.value === undefined) {
      return "Song";
    }
    return found.value.title;
  },
});
</script>

<template>
  <main class="space-y-4">
    <p v-if="loading">Loading the song…</p>
    <template v-else-if="found !== undefined">
      <h1 class="text-2xl font-semibold">{{ found.title }}</h1>
      <p>{{ found.lyric }}</p>
    </template>
    <p v-else>No such song.</p>
  </main>
</template>
