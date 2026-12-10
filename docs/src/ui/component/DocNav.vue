<!-- Every doc under its heading: the sidebar on wide screens, the menu on phones. -->
<script setup lang="ts">
import { docGroups, useDocList } from "../composable/useDocList.ts";

const groups = docGroups({ docs: useDocList() });
</script>

<template>
  <div class="space-y-6">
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
        </li>
      </ul>
    </section>
  </div>
</template>
