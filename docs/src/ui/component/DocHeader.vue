<!-- The bar across the top of every page: home, GitHub, the theme, and the
     docs menu on phones. -->
<script setup lang="ts">
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/vue/drawer";
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import DocNav from "./DocNav.vue";
import ThemeToggle from "./ThemeToggle.vue";
import Button, { buttonClass } from "./Button.vue";
import Icon from "./Icon.vue";

const menuClass = buttonClass({ variant: "soft", size: "md", iconOnly: false });

const menuOpen = ref(false);
const route = useRoute();
watch(
  (): string => {
    return route.path;
  },
  (): void => {
    menuOpen.value = false; // a tapped link closes the menu
  },
);
</script>

<template>
  <header
    class="sticky top-0 z-20 border-b border-zinc-200/70 bg-white/85 backdrop-blur-lg dark:border-zinc-800/70 dark:bg-black/80"
  >
    <div class="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4 md:px-6">
      <RouterLink to="/" class="text-xl font-bold">VHS</RouterLink>
      <div class="flex-1" />
      <Button
        variant="ghost"
        href="https://github.com/veritablestudio/vhs"
        class="max-sm:hidden"
      >
        GitHub
      </Button>
      <ThemeToggle />
      <Drawer v-model:open="menuOpen" side="left" prevent-edge-swipe>
        <DrawerTrigger :class="[menuClass, 'md:hidden']">
          <Icon name="menu" />
          Menu
        </DrawerTrigger>
        <DrawerBackdrop class="bg-black/40" />
        <DrawerContent
          class="h-full w-80 max-w-[85vw] overflow-y-auto rounded-r-3xl bg-white p-4 dark:bg-zinc-950"
        >
          <DrawerTitle class="mb-4 px-3 text-xl font-bold">VHS</DrawerTitle>
          <DocNav />
        </DrawerContent>
      </Drawer>
    </div>
  </header>
</template>
