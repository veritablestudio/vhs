<!-- The bar across the top of every page: home, GitHub, the theme, and the
     docs menu on phones. -->
<script setup lang="ts">
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerHandle,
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
const closeClass = buttonClass({
  variant: "soft",
  size: "sm",
  iconOnly: false,
});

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
      <Drawer v-model:open="menuOpen" side="bottom">
        <DrawerTrigger :class="[menuClass, 'md:hidden']">
          <Icon name="menu" />
          Menu
        </DrawerTrigger>
        <DrawerBackdrop class="bg-black/40" />
        <DrawerContent
          class="flex max-h-[85dvh] w-full flex-col rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] dark:bg-zinc-950"
        >
          <DrawerHandle
            class="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-zinc-300 dark:bg-zinc-700"
          />
          <div
            class="flex shrink-0 items-center justify-between px-4 pt-2 pb-3"
          >
            <DrawerTitle class="px-3 text-lg font-bold">Docs</DrawerTitle>
            <DrawerClose :class="closeClass">Close</DrawerClose>
          </div>
          <div class="min-h-0 overflow-y-auto overscroll-contain px-4 pb-6">
            <DocNav />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  </header>
</template>
