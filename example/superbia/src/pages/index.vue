<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";
import { songs } from "../songs.ts";

useSeo({ title: "Home" });
</script>

<template>
  <main class="mx-auto max-w-lg p-6">
    <h1 class="text-2xl">Superbia</h1>
    <ul class="mt-6 space-y-2">
      <li v-for="song in songs" :key="song.slug">
        <RouterLink :to="`/songs/${song.slug}`" class="text-primary">
          {{ song.title }}
        </RouterLink>
      </li>
    </ul>
    <RouterLink to="/rehearsal" class="mt-6 block">Rehearsal</RouterLink>
    <RouterLink to="/backstage" class="mt-2 block">Backstage</RouterLink>
  </main>
</template>
