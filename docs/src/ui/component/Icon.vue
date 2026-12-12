<!-- Our icons: drawn on a 24 grid with one pen, round ends and round corners,
     to sit beside Google Sans Flex. Sized by the text, colored by the text. -->
<script setup lang="ts">
import { computed } from "vue";

// Every icon is a few lines, each line an SVG path.
const ICONS = {
  sun: [
    "M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z",
    "M12 2.75v1.5M12 19.75v1.5M2.75 12h1.5M19.75 12h1.5",
    "M5.46 5.46l1.06 1.06M17.48 17.48l1.06 1.06M5.46 18.54l1.06-1.06M17.48 6.52l1.06-1.06",
  ],
  moon: ["M19.5 14.25A7.75 7.75 0 0 1 9.75 4.5a7.75 7.75 0 1 0 9.75 9.75Z"],
  menu: ["M4.5 9h15M4.5 15h15"],
  close: ["M6.5 6.5l11 11M17.5 6.5l-11 11"],
  copy: [
    "M11 8h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z",
    "M16 8V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3h1",
  ],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
};

export type IconName = keyof typeof ICONS;

type IconInput = {
  name: IconName;
  stroke?: number; // line thickness on the 24 grid; 2 matches body text
};

const props = withDefaults(defineProps<IconInput>(), { stroke: 2 });

const paths = computed((): Array<string> => {
  return ICONS[props.name];
});
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    class="size-[1.25em] shrink-0"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="d in paths" :key="d" :d="d" />
  </svg>
</template>
