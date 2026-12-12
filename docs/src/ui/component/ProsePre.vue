<!-- Every code block in a .md page: Comark renders `pre` through an app's
     ProsePre. A block written ```ts [src/app/main.ts] is titled with that
     file; anything else, commands included, is just the code. -->
<script setup lang="ts">
import { computed, useAttrs } from "vue";
import CodeFrame from "./CodeFrame.vue";

defineOptions({ inheritAttrs: false }); // Shiki's class and colors go on the <pre>

const attrs = useAttrs();

// The name in the fence's [brackets], or nothing.
const title = computed((): string => {
  if (typeof attrs.filename !== "string") {
    return "";
  }
  return attrs.filename;
});
</script>

<template>
  <CodeFrame :title="title" copy class="my-5">
    <pre v-bind="$attrs" class="!bg-transparent"><slot /></pre>
  </CodeFrame>
</template>
