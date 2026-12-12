<!-- The box every piece of code on the site sits in: docs code blocks, the
     landing page's examples and its folder tree. One place for its look, so
     they never drift apart. A title is only ever a file's name or path, as
     on most docs sites; it runs across the top with Copy beside it. Without
     one, Copy floats in the corner. -->
<script setup lang="ts">
import { computed, ref, useTemplateRef } from "vue";
import Button from "./Button.vue";
import Icon, { type IconName } from "./Icon.vue";

type CodeFrameInput = {
  title?: string; // the file the code is in, as a name or path
  copy?: boolean; // a button that copies everything inside
};

const props = withDefaults(defineProps<CodeFrameInput>(), {
  title: "",
  copy: false,
});

const body = useTemplateRef<HTMLDivElement>("body");
const copied = ref(false);

// Puts the code on the clipboard, and says so for a moment.
async function copyCode(): Promise<void> {
  if (body.value === null) {
    return;
  }
  await navigator.clipboard.writeText(body.value.innerText);
  copied.value = true;
  setTimeout((): void => {
    copied.value = false;
  }, 1500);
}

const icon = computed((): IconName => {
  if (copied.value) {
    return "check";
  }
  return "copy";
});

const label = computed((): string => {
  if (copied.value) {
    return "Copied";
  }
  return "Copy";
});

// Without a title, Copy floats over the code's top right corner, so every
// line keeps room for it at its end.
const bodyClass = computed((): string => {
  if (props.copy && props.title === "") {
    return "pr-12";
  }
  return "pr-4";
});
</script>

<template>
  <div
    class="relative min-w-0 overflow-hidden rounded-3xl bg-zinc-100 dark:bg-zinc-900"
  >
    <!-- Not in a page's markdown copy: there, the code stands alone. -->
    <div
      v-if="title !== ''"
      class="flex h-12 items-center justify-between gap-3 border-b border-zinc-200 pr-2 pl-4 dark:border-zinc-800"
      data-no-md
    >
      <span class="truncate font-mono text-sm text-zinc-500 dark:text-zinc-400">
        {{ title }}
      </span>
      <Button
        v-if="copy"
        size="sm"
        icon-only
        :aria-label="label"
        @click="copyCode"
      >
        <Icon :name="icon" />
      </Button>
    </div>
    <!-- The code scrolls edge to edge, so its scrollbar sits on the box's
         bottom edge. -->
    <div
      ref="body"
      :class="[
        'code-scroll overflow-x-auto py-3 pl-4 font-mono text-code',
        bodyClass,
      ]"
    >
      <slot />
    </div>
    <Button
      v-if="copy && title === ''"
      size="sm"
      icon-only
      :aria-label="label"
      class="absolute top-2 right-2 bg-zinc-100 dark:bg-zinc-900"
      data-no-md
      @click="copyCode"
    >
      <Icon :name="icon" />
    </Button>
  </div>
</template>
