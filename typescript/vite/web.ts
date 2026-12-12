import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type * as TailwindVite from "@tailwindcss/vite";
import type * as VuePlugin from "@vitejs/plugin-vue";
import type { Options as VuePluginOptions } from "@vitejs/plugin-vue";
import type { Plugin, ViteBuilder } from "vite";
import type { Options as VueRouterOptions } from "vue-router/unplugin";
import type * as VueRouterVite from "vue-router/vite";
import { prerender } from "./build.ts";
import { domainPagePath } from "./domain.ts";
import {
  routeMetaOf,
  markdownPlugin,
  type MarkdownOptions,
} from "./markdown.ts";
import { startRenderer } from "./renderer.ts";
import type { RenderMode } from "./prerender.ts";
import { importFromApp, missingPackages } from "./resolve.ts";
import { siteOrigin } from "./sitemap.ts";

// A Vite plugin, typed loosely so a linked vhs's Vite types never clash.
type NamedPlugin = { name: string };

const VIRTUAL_ID = "virtual:vhs/web";
const RESOLVED_VIRTUAL_ID = "\0virtual:vhs/web";

// VHS's own version, from its package.json, for the welcome page's label.
const VHS_VERSION = (
  JSON.parse(
    readFileSync(join(import.meta.dirname, "../../package.json"), "utf8"),
  ) as { version: string }
).version;

// The app's start, for the browser and VHS's prerender Worker to import.
const ENTRY_ID = "virtual:vhs/entry";
const ENTRY = "src/app/main.ts";

// What every VHS web app styles with; vhs() stops if one is missing.
const UI_PACKAGES = ["@ui-sdk/vue", "@ui-sdk/core", "tailwindcss"];

// virtual:vhs/web: the site origin, from vhs({ siteUrl }).
type VirtualModuleCodeInput = {
  origin: string;
  hasApi: boolean;
};
function virtualModuleCode(input: VirtualModuleCodeInput): string {
  return [
    `export const siteOrigin = ${JSON.stringify(input.origin)};`,
    `export const hasApi = ${JSON.stringify(input.hasApi)};`,
    `export const vhsVersion = ${JSON.stringify(VHS_VERSION)};`,
    "",
  ].join("\n");
}

// Serves virtual:vhs/web, and points virtual:vhs/entry at the app's main.
type VirtualModulePluginInput = {
  origin: string;
  hasApi: boolean;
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
        return resolve(root, ENTRY);
      }
      return undefined;
    },
    load: (id: string): string | undefined => {
      if (id !== RESOLVED_VIRTUAL_ID) {
        return undefined;
      }
      return virtualModuleCode({ origin: input.origin, hasApi: input.hasApi });
    },
  };
}

// Adds the app's script to index.html, so the page itself holds no code.
function scriptPlugin(): Plugin {
  return {
    name: "vhs:web:script",
    transformIndexHtml: {
      order: "pre", // before Vite bundles the scripts it finds
      handler: () => {
        return [
          {
            tag: "script",
            attrs: { type: "module", src: `/${ENTRY}` },
            injectTo: "body",
          },
        ];
      },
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
          dedupe: ["vue", "vue-router", "@unhead/vue"],
        }, // one copy of each, even when vhs is linked
        // Dev pre-bundles the browser's packages. Pages load through
        // virtual modules the scanner can't open, so without this it finds
        // their packages late and reloads the page.
        optimizeDeps: {
          // Every page and component, and what they import; server files
          // are never reached, since no page imports them.
          entries: ["src/app/main.ts", "src/**/*.vue"],
          // VHS itself is never pre-bundled: its code imports modules that
          // only exist while the app runs (vue-router/auto-routes,
          // virtual:vhs/web), which the pre-bundler can't open.
          exclude: ["@veritable/vhs"],
          // So what VHS's browser code imports, and no app file shows, is
          // listed here.
          include: [
            "vue-router/experimental",
            "vue/server-renderer",
            "@unhead/vue/client",
            "@veritable/vhs > @comark/vue",
          ],
        },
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
            warn: (message: string): void => {
              client.config.logger.warn(`[vhs] ${message}`);
            },
          });
        } finally {
          await renderer.close();
        }
      },
    },
  };
}

// The web side's plugins: Vue, file routes from every page/, Tailwind, SSG
// and SPA.
type WebOptions = {
  render?: RenderMode;
  vue?: VuePluginOptions;
  vueRouter?: VueRouterOptions;
  markdown?: MarkdownOptions;
};
type WebInput = WebOptions & {
  siteUrl: string;
  hasApi: boolean;
};
async function web(
  input: WebInput,
): Promise<Array<NamedPlugin | Array<NamedPlugin>>> {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  const render = input.render ?? "ssg";

  const root = process.cwd();
  const missing = await missingPackages({ root, names: UI_PACKAGES });
  if (missing.length > 0) {
    throw new Error(
      `VHS web apps style with UI SDK and Tailwind. Add them: pnpm add ${missing.join(" ")}`,
    );
  }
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
  const tailwindVite = (await importFromApp({
    root,
    name: "@tailwindcss/vite",
    subpath: ".",
  })) as typeof TailwindVite;

  return [
    vueRouterVite.default({
      routesFolder: [
        { src: "src/app/page" }, // the root domain, at /
        {
          src: "src/domain",
          filePatterns: ["**/page/**/*"], // every domain's pages, nested too
          path: (file: string): string => {
            return domainPagePath({ file });
          },
        },
      ], // one watched folder, so a new domain's pages appear live
      extensions: [".vue", ".md"],
      dts: "src/app/route.d.ts",
      caseSensitive: true, // one URL per page
      ...input.vueRouter,
      extendRoute: async (route): Promise<void> => {
        const file = route.component;
        if (file !== undefined && file.endsWith(".md")) {
          route.addToMeta(await routeMetaOf({ file })); // title, headings: for sidebars and indexes
        }
        await input.vueRouter?.extendRoute?.(route); // the app's own, if any
      },
    }), // must come before vue
    markdownPlugin({ options: input.markdown }), // .md pages, before vue
    vuePlugin.default(input.vue),
    tailwindVite.default(),
    virtualModulePlugin({ origin, hasApi: input.hasApi }),
    scriptPlugin(),
    buildPlugin({ origin, render }),
  ];
}

export { web, type NamedPlugin, type WebInput, type WebOptions };
