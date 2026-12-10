// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { useHead, useSeoMeta } from "@unhead/vue";
import { siteOrigin } from "virtual:vhs/web";
import { computed } from "vue";
import { useRoute } from "vue-router";
import type { RenderMode } from "./render.ts";
import { titleFromTemplate } from "./title.ts";

// What a page can set with definePage({ meta: { ... } }).
declare module "vue-router" {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface RouteMeta {
    render?: RenderMode; // "ssg" is built to HTML, "spa" renders in browsers
    paths?: () => Array<string> | Promise<Array<string>>; // URLs to build
  } // an interface, since only interfaces merge
}

// Head tags for search and link previews; a page's values beat app.vue's.
// title and description can be functions, for a page whose data loads
// after it starts: title: () => song.title.
type UseSeoInput = {
  title?: string | (() => string);
  titleTemplate?: string;
  description?: string | (() => string);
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

  let twitterCard: "summary_large_image" | undefined = undefined;
  if (image !== undefined) {
    twitterCard = "summary_large_image"; // only a call with an image
  }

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
