import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type * as ComarkVite from "@comark/vue/vite";
import type * as NuxtUiVite from "@nuxt/ui/vite";
import type { NuxtUIOptions } from "@nuxt/ui/vite";
import type * as VuePlugin from "@vitejs/plugin-vue";
import type { Options as VuePluginOptions } from "@vitejs/plugin-vue";
import type { Plugin, PluginOption, ViteBuilder } from "vite";
import type * as VueRouterVite from "vue-router/vite";
import { prerender } from "./build.ts";
import type { RenderMode } from "./prerender.ts";
import { importFromApp } from "./resolve.ts";
import { siteOrigin } from "./sitemap.ts";

const VIRTUAL_ID = "virtual:vhs/web";
const RESOLVED_VIRTUAL_ID = "\0virtual:vhs/web";

// Where the server build goes: a private folder, never shipped.
const SERVER_OUT_DIR = ".vhs/prerender";

// The code of virtual:vhs/web: web()'s settings, readable from the app,
// and the install for Nuxt UI plus Comark's <Markdown> on every page.
// Comark's <Markdown> loads its parser asynchronously, which Vue only
// waits for inside a <Suspense>, so the one VHS registers brings its own.
type VirtualModuleCodeInput = { origin: string };
function virtualModuleCode(input: VirtualModuleCodeInput): string {
  return `import ui from "@nuxt/ui/vue-plugin";
import { Markdown as ComarkMarkdown } from "@comark/vue";
import { Suspense, defineComponent, h } from "vue";

export const siteOrigin = ${JSON.stringify(input.origin)};

const Markdown = defineComponent({
  name: "Markdown",
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    return () => {
      return h(Suspense, null, {
        default: () => {
          return h(ComarkMarkdown, attrs, slots);
        },
      });
    };
  },
});

export function installUi(app) {
  app.use(ui);
  app.component("Markdown", Markdown);
}
`;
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

// The build: Vite builds the browser bundle and a server bundle of
// src/main.ts, then every ssg page is rendered into an HTML file.
type BuildPluginInput = {
  origin: string;
  render: RenderMode;
  entry: string;
};
function buildPlugin(input: BuildPluginInput): Plugin {
  let root = process.cwd();

  return {
    name: "vhs:web:build",
    config: (config) => {
      root = resolve(config.root ?? process.cwd());
      return {
        // Build every environment (client and server) in one `vite build`.
        builder: {},
        // One copy of each, loaded from the app. A linked vhs (link:../vhs)
        // has its own copies; two Vues in one page silently break it.
        resolve: {
          dedupe: ["vue", "vue-router", "@unhead/vue", "@nuxt/ui"],
        },
        // The prerender runs in Node, so the server bundle carries every
        // dependency with it. That also lets Nuxt UI's plugin rewrite its
        // Nuxt-only imports, which Node can't load.
        ssr: { noExternal: true },
        environments: {
          client: {
            build: { ssrManifest: true },
          },
          ssr: {
            build: {
              outDir: SERVER_OUT_DIR,
              rollupOptions: {
                input: { main: resolve(root, input.entry) },
                output: { entryFileNames: "[name].mjs" },
              },
            },
          },
        },
      };
    },
    buildApp: {
      order: "post",
      handler: async (builder: ViteBuilder): Promise<void> => {
        for (const environment of Object.values(builder.environments)) {
          if (!environment.isBuilt) {
            await builder.build(environment);
          }
        }
        const client = builder.environments.client;
        const server = builder.environments.ssr;
        if (client === undefined || server === undefined) {
          throw new Error("vhs needs Vite's client and ssr environments.");
        }
        const outDir = resolve(root, client.config.build.outDir);
        const serverOutDir = resolve(root, server.config.build.outDir);
        await prerender({
          outDir,
          serverEntry: join(serverOutDir, "main.mjs"),
          origin: input.origin,
          render: input.render,
        });
        await rm(serverOutDir, { recursive: true, force: true });
      },
    },
  };
}

// The web tape's Vite plugin, for vite.config.ts:
//   plugins: [web({ siteUrl: "https://superbia.example" })]
// The UI is always Nuxt UI (with its Tailwind, Reka UI and motion-v) plus
// Comark for markdown: one opinionated stack, no option. render is the
// default for routes that don't set their own. entry is the app's
// src/main.ts. nuxtUi, vue and vueRouter pass options through as-is.
type WebInput = {
  siteUrl: string;
  render?: RenderMode;
  entry?: string;
  nuxtUi?: NuxtUIOptions;
  vue?: VuePluginOptions;
  vueRouter?: Parameters<(typeof VueRouterVite)["default"]>[0];
};
async function web(input: WebInput): Promise<Array<PluginOption>> {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  const render = input.render ?? "ssg";
  const entry = input.entry ?? "src/main.ts";

  // Each plugin comes from the app's own node_modules (see resolve.ts).
  const root = process.cwd();
  const vueRouterVite = (await importFromApp({
    root,
    name: "vue-router",
    subpath: "./vite",
  })) as typeof VueRouterVite;
  const vuePlugin = (await importFromApp({
    root,
    name: "@vitejs/plugin-vue",
    subpath: ".",
  })) as typeof VuePlugin;
  const nuxtUiVite = (await importFromApp({
    root,
    name: "@nuxt/ui",
    subpath: "./vite",
  })) as typeof NuxtUiVite;
  const comarkVite = (await importFromApp({
    root,
    name: "@comark/vue",
    subpath: "./vite",
  })) as typeof ComarkVite;

  // Nuxt UI only registers its Prose components (the styling for Comark's
  // <Markdown>) when asked. Markdown is always on, so prose comes last and
  // always wins.
  const nuxtUiOptions: NuxtUIOptions = { ...input.nuxtUi, prose: true };

  // File-based pages (src/pages) must come before the Vue plugin. URLs are
  // case-sensitive (vue-router's next default), so each page has one URL.
  return [
    vueRouterVite.default({ caseSensitive: true, ...input.vueRouter }),
    vuePlugin.default(input.vue),
    nuxtUiVite.default(nuxtUiOptions),
    comarkVite.default(),
    virtualModulePlugin({ origin }),
    buildPlugin({ origin, render, entry }),
  ];
}

export { web, type WebInput };
