<script setup lang="ts">
import { useSeo } from "@veritable/vhs/vue";

useSeo({
  siteName: "Superbia",
  titleTemplate: "%s · Superbia",
  description: "A musical about turning thirty.",
});

// Every page, in the order the nav lists them.
const PAGES = [
  { to: "/", label: "Home" },
  { to: "/about", label: "About" },
  { to: "/song", label: "Songs" },
  { to: "/song/sunday", label: "Sunday" },
  { to: "/rehearsal", label: "Rehearsal" },
  { to: "/room/42", label: "Room 42" },
  { to: "/auth", label: "Sign in" },
];
</script>

<template>
  <div class="mx-auto max-w-lg space-y-8 p-6">
    <nav class="flex flex-col gap-1 text-sm">
      <RouterLink
        v-for="page in PAGES"
        :key="page.to"
        :to="page.to"
        class="text-neutral-500 hover:text-primary"
        exact-active-class="text-primary font-semibold"
        >{{ page.label }}</RouterLink
      >
    </nav>
    <RouterView />
  </div>
</template>
