/// <reference types="vite/client" />
// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { useHead, useSeoMeta } from "@unhead/vue";
import { ViteSSG, type ViteSSGContext } from "vite-ssg";
import { installUi, siteOrigin } from "virtual:vhs/web";
import { computed, type Component } from "vue";
import { useRoute } from "vue-router";
import { handleHotUpdate, routes } from "vue-router/auto-routes";
import type { RenderMode } from "./prerender.ts";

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

// True when the page arrived as prerendered HTML for Vue to take over. An
// "spa" page arrives as an empty shell, so Vue renders it from scratch.
function shouldHydrate(): boolean {
  if (import.meta.env.SSR) {
    return false;
  }
  const root = document.getElementById("app");
  if (root === null) {
    return false;
  }
  return root.childElementCount > 0;
}

// The app's entry, for src/main.ts:
//   export const createApp = createWebApp({ app: App });
// setup is the escape hatch for anything else (Pinia, error tracking).
type CreateWebAppInput = {
  app: Component;
  setup?: (context: ViteSSGContext) => void | Promise<void>;
};
function createWebApp(input: CreateWebAppInput): ReturnType<typeof ViteSSG> {
  return ViteSSG(
    input.app,
    // sensitive: /Songs and /songs are different URLs, matching vite.ts.
    { routes, sensitive: true },
    async (context: ViteSSGContext): Promise<void> => {
      installUi(context.app);
      if (import.meta.hot) {
        handleHotUpdate(context.router);
      }
      if (input.setup !== undefined) {
        await input.setup(context);
      }
    },
    { hydration: shouldHydrate() },
  );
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

  useHead({
    titleTemplate: input.titleTemplate,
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

export { createWebApp, useSeo, type RenderMode, type UseSeoInput };
