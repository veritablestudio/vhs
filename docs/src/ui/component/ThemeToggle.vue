<!-- Light or dark, remembered on this device. -->
<script setup lang="ts">
import { computed } from "vue";
import { useTheme } from "../composable/useTheme.ts";
import Button from "./Button.vue";
import Icon from "./Icon.vue";

const { dark, toggleTheme } = useTheme();

// What pressing it does, for screen readers.
const label = computed((): string => {
  if (dark.value) {
    return "Use light mode";
  }
  return "Use dark mode";
});
</script>

<template>
  <Button variant="ghost" icon-only :aria-label="label" @click="toggleTheme">
    <Icon v-if="dark" name="sun" />
    <Icon v-else name="moon" />
  </Button>
</template>
