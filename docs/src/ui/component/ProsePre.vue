<!-- Every code block in a .md page: Comark renders `pre` through an app's
     ProsePre. It scrolls inside its frame and copies with one press. -->
<script setup lang="ts">
import { computed, ref, useTemplateRef } from "vue";
import Button from "./Button.vue";
import Icon, { type IconName } from "./Icon.vue";

defineOptions({ inheritAttrs: false }); // Shiki's class and colors go on the <pre>

const code = useTemplateRef<HTMLPreElement>("code");
const copied = ref(false);

// Puts the block's text on the clipboard, and says so for a moment.
async function copyCode(): Promise<void> {
  if (code.value === null) {
    return;
  }
  await navigator.clipboard.writeText(code.value.innerText);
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
</script>

<template>
  <div
    class="relative my-4 overflow-hidden rounded-3xl bg-zinc-100 dark:bg-zinc-900"
  >
    <pre
      ref="code"
      v-bind="$attrs"
      class="code-scroll overflow-x-auto !bg-transparent px-4 py-3 text-sm"
    ><slot /></pre>
    <Button
      size="sm"
      class="absolute top-2 right-2 bg-zinc-100 dark:bg-zinc-900"
      data-no-md
      @click="copyCode"
    >
      <Icon :name="icon" />
      {{ label }}
    </Button>
  </div>
</template>
