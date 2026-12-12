<!-- Every doc under its heading: the sidebar on wide screens, the menu on phones.
     Under the open doc, its sections, on a thin line like a folder's tree. -->
<script setup lang="ts">
import { useRoute } from "vue-router";
import type { MarkdownHeading } from "@veritable/vhs/vue";
import { computed } from "vue";
import { docGroups, useDocList } from "../composable/useDocList.ts";

const groups = docGroups({ docs: useDocList() });
const route = useRoute();

// The open doc's ## headings, which VHS puts on its route.
const headings = computed((): Array<MarkdownHeading> => {
  if (route.meta.headings === undefined) {
    return [];
  }
  return route.meta.headings;
});

// Whether a doc is the one open now, so its sections show under it.
type IsOpenInput = { path: string };
function isOpen(input: IsOpenInput): boolean {
  return route.path === input.path;
}
</script>

<template>
  <!-- Groups 40px apart, more than a link row, so each reads as its own;
       a group's label sits close on its first link, as a heading does. -->
  <div class="space-y-10">
    <section v-for="group in groups" :key="group.name">
      <h2 class="mb-1 px-3 text-sm font-semibold text-zinc-500">
        {{ group.name }}
      </h2>
      <ul>
        <li v-for="doc in group.docs" :key="doc.path">
          <RouterLink
            :to="doc.path"
            class="block rounded-full px-3 py-1.5 text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
            active-class="!bg-primary/15 font-semibold !text-zinc-950 dark:!text-white"
          >
            {{ doc.title }}
          </RouterLink>
          <ul
            v-if="isOpen({ path: doc.path }) && headings.length > 0"
            class="mt-1 mb-2 ml-5 border-l border-zinc-200 dark:border-zinc-800"
          >
            <li v-for="heading in headings" :key="heading.id">
              <RouterLink
                :to="{ path: doc.path, hash: `#${heading.id}` }"
                class="block py-1 pl-4 text-zinc-500 transition-colors hover:text-zinc-950 dark:hover:text-white"
              >
                {{ heading.text }}
              </RouterLink>
            </li>
          </ul>
        </li>
      </ul>
    </section>
  </div>
</template>
