<!-- The bar across the top of every page: home, GitHub, the theme, and the
     docs menu on phones, which covers the screen below the same top row. -->
<script setup lang="ts">
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/vue/dialog";
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import DocNav from "./DocNav.vue";
import ThemeToggle from "./ThemeToggle.vue";
import VhsMark from "./VhsMark.vue";
import Button, { buttonClass } from "./Button.vue";
import Icon from "./Icon.vue";

// Menu and Close: the same button in the same spot, so opening the menu
// reads as the button changing.
const menuClass = buttonClass({ variant: "soft", size: "md", iconOnly: false });

const menuOpen = ref(false);
const route = useRoute();
watch(
  (): string => {
    return route.fullPath; // a section's link changes only the #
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
    <div class="mx-auto flex h-14 max-w-4xl items-center gap-1 px-4 md:px-6">
      <RouterLink to="/" class="flex items-center gap-2 text-xl font-bold">
        <VhsMark />
        VHS
      </RouterLink>
      <div class="flex-1" />
      <Button
        variant="ghost"
        href="https://github.com/veritablestudio/vhs"
        class="max-sm:hidden"
      >
        GitHub
      </Button>
      <ThemeToggle />
      <Dialog v-model:open="menuOpen">
        <DialogTrigger :class="[menuClass, 'md:hidden']">
          <Icon name="menu" />
          Menu
        </DialogTrigger>
        <!-- The whole screen, its top row the header's own, so only Menu
             turning into Close shows it opened. The list gets the room to
             grow, and scrolls inside. -->
        <DialogContent
          class="fixed inset-0 z-30 flex flex-col bg-white dark:bg-black"
        >
          <div
            class="flex h-14 shrink-0 items-center justify-between border-b border-zinc-200/70 px-4 dark:border-zinc-800/70"
          >
            <DialogTitle class="flex items-center gap-2 text-xl font-bold">
              <VhsMark />
              VHS
            </DialogTitle>
            <DialogClose :class="menuClass">
              <Icon name="close" />
              Close
            </DialogClose>
          </div>
          <div
            class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-lg"
          >
            <DocNav />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  </header>
</template>
