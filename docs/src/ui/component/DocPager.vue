<!-- The previous and next doc, at the bottom of every doc. -->
<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useDocList, type Doc } from "../composable/useDocList.ts";

const docs = useDocList();
const route = useRoute();

// The docs on either side of this one, when there are any.
type Neighbors = {
  previous: Doc | undefined;
  next: Doc | undefined;
};
const neighbors = computed((): Neighbors => {
  const index = docs.findIndex((doc: Doc): boolean => {
    return doc.path === route.path;
  });
  if (index === -1) {
    return { previous: undefined, next: undefined };
  }
  return { previous: docs[index - 1], next: docs[index + 1] };
});
</script>

<template>
  <nav
    class="mt-12 grid gap-2 sm:grid-cols-2"
    aria-label="Previous and next"
    data-no-md
  >
    <RouterLink
      v-if="neighbors.previous"
      :to="neighbors.previous.path"
      class="rounded-3xl border border-zinc-200 p-4 hover:border-primary-ink dark:border-zinc-800"
    >
      <span class="block text-sm text-zinc-500">Previous</span>
      <span class="font-semibold">{{ neighbors.previous.title }}</span>
    </RouterLink>
    <RouterLink
      v-if="neighbors.next"
      :to="neighbors.next.path"
      class="rounded-3xl border border-zinc-200 p-4 text-right hover:border-primary-ink sm:col-start-2 dark:border-zinc-800"
    >
      <span class="block text-sm text-zinc-500">Next</span>
      <span class="font-semibold">{{ neighbors.next.title }}</span>
    </RouterLink>
  </nav>
</template>
