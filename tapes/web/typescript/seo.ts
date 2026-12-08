// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { useHead, useSeoMeta } from "@unhead/vue";
import { siteOrigin } from "virtual:vhs/web";
import { computed } from "vue";
import { useRoute } from "vue-router";
import type { RenderMode } from "./prerender.ts";
import { titleFromTemplate } from "./title.ts";

// What a page can set with definePage({ meta: { ... } }).
declare module "vue-router" {
  // Extending a library's type needs interface: only interfaces merge.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface RouteMeta {
    // "ssg" builds the page into HTML; "spa" renders it in the browser.
    render?: RenderMode;
    // For a dynamic "ssg" route: every URL to build, like ["/songs/sunday"].
    paths?: () => Array<string> | Promise<Array<string>>;
  }
}

// Head tags for search engines and link previews. Call it in app.vue for
// the site's defaults, and in a page for that page; the page's values win.
// An image starting with "/" becomes a full URL, which previews require.
type UseSeoInput = {
  title?: string;
  titleTemplate?: string;
  description?: string;
  image?: string;
  siteName?: string;
};
function useSeo(input: UseSeoInput): void {
  const route = useRoute();
  const url = computed((): string => {
    return siteOrigin + route.path;
  });

  let image = input.image;
  if (image !== undefined && image.startsWith("/")) {
    image = siteOrigin + image;
  }

  // Only a call that sets an image picks the large preview card, so a page
  // without its own image keeps the site's card.
  let twitterCard: "summary_large_image" | undefined = undefined;
  if (image !== undefined) {
    twitterCard = "summary_large_image";
  }

  // Only the call that sets the template (usually app.vue) sets it.
  let titleTemplate: ((title?: string) => string | null) | undefined =
    undefined;
  if (input.titleTemplate !== undefined) {
    const template = input.titleTemplate;
    titleTemplate = (title?: string): string | null => {
      return titleFromTemplate({ title, template, siteName: input.siteName });
    };
  }

  useHead({
    titleTemplate,
    link: [{ rel: "canonical", href: url }],
  });
  useSeoMeta({
    title: input.title,
    ogTitle: input.title,
    twitterTitle: input.title,
    description: input.description,
    ogDescription: input.description,
    twitterDescription: input.description,
    ogImage: image,
    twitterImage: image,
    twitterCard,
    ogSiteName: input.siteName,
    ogUrl: url,
    ogType: "website",
  });
}

export { useSeo, type UseSeoInput };
