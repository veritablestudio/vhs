import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import comark from "@comark/vue/vite";
import nuxtUi, { type NuxtUIOptions } from "@nuxt/ui/vite";
import vue, { type Options as VuePluginOptions } from "@vitejs/plugin-vue";
import type { Plugin, PluginOption } from "vite";
import type {} from "vite-ssg";
import vueRouter from "vue-router/vite";
import { pathsToPrerender, type RenderMode } from "./prerender.ts";
import { robotsTxt, siteOrigin, sitemapXml } from "./sitemap.ts";
import type {} from "./web.ts";

const VIRTUAL_ID = "virtual:vhs/web";
const RESOLVED_VIRTUAL_ID = "\0virtual:vhs/web";

// The code of virtual:vhs/web: web()'s settings, readable from the app,
// and the install for Nuxt UI plus Comark's <Markdown> on every page.
type VirtualModuleCodeInput = { origin: string };
function virtualModuleCode(input: VirtualModuleCodeInput): string {
  return [
    'import ui from "@nuxt/ui/vue-plugin";',
    'import { Markdown } from "@comark/vue";',
    `export const siteOrigin = ${JSON.stringify(input.origin)};`,
    'export function installUi(app) { app.use(ui); app.component("Markdown", Markdown); }',
  ].join("\n");
}

// Serves virtual:vhs/web.
type VirtualModulePluginInput = { origin: string };
function virtualModulePlugin(input: VirtualModulePluginInput): Plugin {
  return {
    name: "vhs:web:virtual",
    resolveId: (id: string): string | undefined => {
      if (id === VIRTUAL_ID) {
        return RESOLVED_VIRTUAL_ID;
      }
      return undefined;
    },
    load: (id: string): string | undefined => {
      if (id !== RESOLVED_VIRTUAL_ID) {
        return undefined;
      }
      return virtualModuleCode({ origin: input.origin });
    },
  };
}

// The 404 page is prerendered at /404 (as 404.html, which Cloudflare's
// "404-page" mode serves for unknown URLs), but it isn't a page to index.
type IsIndexableInput = { path: string };
function isIndexable(input: IsIndexableInput): boolean {
  return input.path !== "/404";
}

// Tells vite-ssg what to build and how, then writes sitemap.xml and
// robots.txt next to the built pages.
type SsgPluginInput = { origin: string; render: RenderMode };
function ssgPlugin(input: SsgPluginInput): Plugin {
  let outDir = "dist";
  let prerendered: Array<string> = [];

  return {
    name: "vhs:web:ssg",
    config: () => {
      return {
        // One copy of each, loaded from the app. A linked vhs (link:../vhs)
        // has its own copies; two Vues in one page silently break it.
        resolve: {
          dedupe: ["vue", "vue-router", "@unhead/vue", "vite-ssg"],
        },
        // Nuxt UI leaves Nuxt-only imports in its files. Bundling it into the
        // prerender build lets its own plugin rewrite them; Node can't.
        ssr: { noExternal: ["@nuxt/ui"] },
        ssgOptions: {
          // /songs → songs.html: Cloudflare serves it at /songs, with no
          // trailing slash and no ".html" in the address.
          dirStyle: "flat",
          formatting: "minify",
          includedRoutes: async (_paths, routes): Promise<Array<string>> => {
            prerendered = await pathsToPrerender({
              routes,
              render: input.render,
            });
            return prerendered;
          },
          onFinished: async (): Promise<void> => {
            const indexable = prerendered.filter((path: string): boolean => {
              return isIndexable({ path });
            });
            await writeFile(
              resolve(outDir, "sitemap.xml"),
              sitemapXml({ siteUrl: input.origin, paths: indexable }),
            );
            await writeFile(
              resolve(outDir, "robots.txt"),
              robotsTxt({ siteUrl: input.origin }),
            );
          },
        },
      };
    },
    configResolved: (config): void => {
      outDir = resolve(config.root, config.build.outDir);
    },
  };
}

// The web tape's Vite plugin, for vite.config.ts:
//   plugins: [web({ siteUrl: "https://superbia.example" })]
// The UI is always Nuxt UI (with its Tailwind, Reka UI and motion-v) plus
// Comark for markdown: one opinionated stack, no option. render is the
// default for routes that don't set their own.
type WebInput = {
  siteUrl: string;
  render?: RenderMode;
  // Passed to Nuxt UI as-is, like its theme colors:
  //   nuxtUi: { ui: { colors: { primary: "violet", neutral: "mauve" } } }
  nuxtUi?: NuxtUIOptions;
  // Passed to @vitejs/plugin-vue as-is, like TresJS's compiler options:
  //   vue: templateCompilerOptions
  vue?: VuePluginOptions;
};
function web(input: WebInput): Array<PluginOption> {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  const render = input.render ?? "ssg";

  // File-based pages (src/pages) must come before the Vue plugin. URLs are
  // case-sensitive (vue-router's next default), so each page has one URL.
  const plugins: Array<PluginOption> = [
    vueRouter({ caseSensitive: true }),
    vue(input.vue),
  ];
  // Nuxt UI only registers its Prose components (the styling for Comark's
  // <Markdown>) when asked. Markdown is always on, so prose comes last and
  // always wins.
  const nuxtUiOptions: NuxtUIOptions = { ...input.nuxtUi, prose: true };
  plugins.push(
    nuxtUi(nuxtUiOptions),
    comark(),
    virtualModulePlugin({ origin }),
    ssgPlugin({ origin, render }),
  );
  return plugins;
}

export { web, type WebInput };
