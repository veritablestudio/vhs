<!-- Around every doc page: the header, the docs' sidebar pinned on the left,
     and the page with the next doc and the footer under it. app.vue keeps it
     mounted while only the page changes, so the sidebar stays where it was
     scrolled. The footer lives under the text, never under the sidebar, so
     nothing pushes the sidebar at the bottom of a page. All widths are
     Tailwind's own: the 4xl frame holds the 14rem sidebar (w-56), a 2.5rem gap
     (gap-10), and the text column, which takes the rest, up to 2xl. -->
<script setup lang="ts">
import DocHeader from "./DocHeader.vue";
import DocNav from "./DocNav.vue";
import DocPager from "./DocPager.vue";
import SiteFooter from "./SiteFooter.vue";
</script>

<template>
  <DocHeader />
  <div class="mx-auto flex max-w-4xl gap-10 px-4 md:px-6">
    <nav
      class="sidebar-scroll sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto overscroll-contain py-8 md:block"
      aria-label="Docs"
    >
      <DocNav />
    </nav>
    <div class="min-w-0 max-w-2xl flex-1 pt-8 md:pt-10">
      <div class="doc"><slot /></div>
      <DocPager />
      <SiteFooter in-column class="mt-16" />
    </div>
  </div>
</template>
