import { resolve } from "node:path";
import type * as ComarkVite from "@comark/vue/vite";
import type * as NuxtUiVite from "@nuxt/ui/vite";
import type { NuxtUIOptions } from "@nuxt/ui/vite";
import type * as VuePlugin from "@vitejs/plugin-vue";
import type { Options as VuePluginOptions } from "@vitejs/plugin-vue";
import type { Plugin, ViteBuilder } from "vite";
import type { Options as VueRouterOptions } from "vue-router/unplugin";
import type * as VueRouterVite from "vue-router/vite";
import { prerender } from "./build.ts";
import { startRenderer } from "./renderer.ts";
import type { RenderMode } from "./prerender.ts";
import { importFromApp } from "./resolve.ts";
import { siteOrigin } from "./sitemap.ts";

// A Vite plugin, typed loosely so a linked vhs's Vite types never clash.
type NamedPlugin = { name: string };

const VIRTUAL_ID = "virtual:vhs/web";
const RESOLVED_VIRTUAL_ID = "\0virtual:vhs/web";

// The app's src/main.ts, for VHS's prerender Worker to import.
const ENTRY_ID = "virtual:vhs/entry";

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

// Serves virtual:vhs/web, and points virtual:vhs/entry at the app's main.
type VirtualModulePluginInput = {
  origin: string;
  entry: string;
};
function virtualModulePlugin(input: VirtualModulePluginInput): Plugin {
  let root = process.cwd();
  return {
    name: "vhs:web:virtual",
    configResolved: (config): void => {
      root = config.root;
    },
    resolveId: (id: string): string | undefined => {
      if (id === VIRTUAL_ID) {
        return RESOLVED_VIRTUAL_ID;
      }
      if (id === ENTRY_ID) {
        return resolve(root, input.entry);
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

// The build: after every bundle and Worker is built, every ssg page to HTML.
type BuildPluginInput = {
  origin: string;
  render: RenderMode;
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
        environments: {
          client: {
            build: { ssrManifest: true }, // which chunks each page preloads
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
        if (client === undefined) {
          throw new Error("vhs needs Vite's client environment.");
        }
        const outDir = resolve(root, client.config.build.outDir);
        // Cloudflare's plugin has written every Worker by now (it runs first),
        // so the preview can start the prerender Worker.
        const renderer = await startRenderer({ root });
        try {
          await prerender({
            outDir,
            renderer,
            origin: input.origin,
            render: input.render,
          });
        } finally {
          await renderer.close();
        }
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
    virtualModulePlugin({ origin, entry }),
    buildPlugin({ origin, render }),
  ];
}

export { web, type NamedPlugin, type WebInput };
