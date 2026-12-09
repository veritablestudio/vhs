import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type * as ComarkVite from "@comark/vue/vite";
import type * as NuxtUiVite from "@nuxt/ui/vite";
import type { NuxtUIOptions } from "@nuxt/ui/vite";
import type * as VuePlugin from "@vitejs/plugin-vue";
import type { Options as VuePluginOptions } from "@vitejs/plugin-vue";
import type { Plugin, ViteBuilder } from "vite";
import type { Options as VueRouterOptions } from "vue-router/unplugin";
import type * as VueRouterVite from "vue-router/vite";
import { prerender } from "./build.ts";
import type { RenderMode } from "./prerender.ts";
import { importFromApp } from "./resolve.ts";
import { siteOrigin } from "./sitemap.ts";

// A Vite plugin, typed loosely so a linked vhs's Vite types never clash.
type NamedPlugin = { name: string };

const VIRTUAL_ID = "virtual:vhs/web";
const RESOLVED_VIRTUAL_ID = "\0virtual:vhs/web";

// Where the server build goes: a private folder, never shipped.
const SERVER_OUT_DIR = ".vhs/prerender";

// virtual:vhs/web: the site origin, Nuxt UI, and a Suspense-wrapped <Markdown>.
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

// The build: client and server bundles, then every ssg page to HTML.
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
        builder: {}, // every environment in one build
        resolve: {
          dedupe: ["vue", "vue-router", "@unhead/vue", "@nuxt/ui"],
        }, // one copy of each, even when vhs is linked
        ssr: { noExternal: true }, // bundle all deps, Nuxt UI included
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

// The web tape's plugin: Vue, Nuxt UI with Comark, file routes, SSG and SPA.
type WebInput = {
  siteUrl: string;
  render?: RenderMode;
  entry?: string;
  nuxtUi?: NuxtUIOptions;
  vue?: VuePluginOptions;
  vueRouter?: VueRouterOptions;
};
async function web(
  input: WebInput,
): Promise<Array<NamedPlugin | Array<NamedPlugin>>> {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  const render = input.render ?? "ssg";
  const entry = input.entry ?? "src/main.ts";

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

  const nuxtUiOptions: NuxtUIOptions = {
    ...input.nuxtUi,
    prose: true, // styles <Markdown>
  };

  return [
    vueRouterVite.default({
      caseSensitive: true, // one URL per page
      ...input.vueRouter,
    }), // must come before vue
    vuePlugin.default(input.vue),
    nuxtUiVite.default(nuxtUiOptions),
    comarkVite.default(),
    virtualModulePlugin({ origin }),
    buildPlugin({ origin, render, entry }),
  ];
}

export { web, type NamedPlugin, type WebInput };
