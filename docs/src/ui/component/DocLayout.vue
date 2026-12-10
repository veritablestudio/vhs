<!-- Every .md page: the docs' sidebar beside it, and the next doc below. -->
<script setup lang="ts">
import DocHeader from "./DocHeader.vue";
import DocNav from "./DocNav.vue";
import DocPager from "./DocPager.vue";
import SiteFooter from "./SiteFooter.vue";

defineProps<{ frontmatter: Record<string, unknown> }>(); // from vhs({ markdown: { layout } })
</script>

<template>
  <DocHeader />
  <div class="mx-auto flex max-w-6xl gap-8 px-4 md:px-6">
    <nav
      class="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto py-8 md:block"
      aria-label="Docs"
    >
      <DocNav />
    </nav>
    <main class="min-w-0 max-w-3xl flex-1 py-8 md:py-10">
      <div class="doc"><slot /></div>
      <DocPager />
    </main>
  </div>
  <SiteFooter />
</template>
