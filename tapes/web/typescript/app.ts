/// <reference types="vite/client" />
// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import type { VueHeadClient } from "@unhead/vue";
import { createHead as createBrowserHead } from "@unhead/vue/client";
import { installUi } from "virtual:vhs/web";
import {
  createApp as createBrowserApp,
  createSSRApp,
  type App,
  type Component,
} from "vue";
import {
  createMemoryHistory,
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
  type RouterOptions,
  type RouteRecordRaw,
} from "vue-router";
import { handleHotUpdate, routes } from "vue-router/auto-routes";
import { renderToString } from "vue/server-renderer";
import {
  injectApp,
  injectHead,
  preloadLinks,
  type SsrManifest,
} from "./html.ts";
import { shouldHydrate } from "./hydrate.ts";
import { installTransitions } from "./transitions.ts";

// What src/main.ts hands to createApp: the root component, an optional
// setup (the escape hatch: Pinia, plugins, router guards), and options
// for vue-router (like scrollBehavior).
type SetupInput = {
  app: App;
  router: Router;
};
type CreateAppInput = {
  app: Component;
  setup?: (input: SetupInput) => void | Promise<void>;
  router?: Omit<Partial<RouterOptions>, "history" | "routes">;
};

// What createApp returns, as src/main.ts's default export. The prerender
// imports it to list the routes and render each page to HTML.
type RenderInput = {
  url: string;
  template: string;
  manifest: SsrManifest;
};
type WebEntry = {
  routes: ReadonlyArray<RouteRecordRaw>;
  render: (input: RenderInput) => Promise<string>;
};

// One app instance: Vue, the head manager, the router, Nuxt UI, and the
// app's own setup, in that order. The caller picks the head and the
// history: the address bar in the browser, memory in the prerender.
type BuildInput = {
  input: CreateAppInput;
  head: VueHeadClient;
  history: RouterHistory;
  ssr: boolean;
};
type Built = {
  app: App;
  router: Router;
};
async function build(input: BuildInput): Promise<Built> {
  let app = createBrowserApp(input.input.app);
  if (input.ssr) {
    app = createSSRApp(input.input.app);
  }
  app.use(input.head);

  // sensitive: /Songs and /songs are different pages, so each has one URL.
  const router = createRouter({
    ...input.input.router,
    history: input.history,
    routes,
    sensitive: true,
  });

  installUi(app);
  await input.input.setup?.({ app, router });
  app.use(router);
  return { app, router };
}

// The browser: hydrate a prerendered page, or render the shell from
// scratch, then mount.
type StartInput = { input: CreateAppInput };
async function start(input: StartInput): Promise<void> {
  const hydrate = shouldHydrate({ root: document.getElementById("app") });
  const built = await build({
    input: input.input,
    head: createBrowserHead(),
    history: createWebHistory(import.meta.env.BASE_URL),
    ssr: hydrate,
  });
  installTransitions({ router: built.router });
  if (import.meta.hot) {
    handleHotUpdate(built.router);
  }
  await built.router.isReady();
  built.app.mount("#app");
}

// The prerender: one page to finished HTML. The app's markup goes into the
// template's <div id="app">, its chunks into <head>, then Unhead adds the
// page's title and meta tags.
type RenderPageInput = {
  input: CreateAppInput;
  page: RenderInput;
};
async function renderPage(input: RenderPageInput): Promise<string> {
  const { createHead, transformHtmlTemplate } =
    await import("@unhead/vue/server");
  const head = createHead();
  const built = await build({
    input: input.input,
    head,
    history: createMemoryHistory(),
    ssr: true,
  });
  await built.router.push(input.page.url);
  await built.router.isReady();

  const context: { modules?: Set<string> } = {};
  const appHtml = await renderToString(built.app, context);

  let html = injectApp({ template: input.page.template, appHtml });
  const links = preloadLinks({
    modules: Array.from(context.modules ?? []),
    manifest: input.page.manifest,
    template: input.page.template,
  });
  html = injectHead({ html, tags: links });

  return transformHtmlTemplate(head, html);
}

// render in the browser: never called, since only the prerender renders.
function renderOnlyOnServer(): Promise<string> {
  throw new Error("render only runs in the prerender.");
}

// The app, for src/main.ts:
//   export default createApp({ app: App });
// In the browser it starts right away. The prerender uses the returned
// routes and render.
function createApp(input: CreateAppInput): WebEntry {
  // The browser returns early, so the bundler drops renderPage, and the
  // server renderer with it, from the browser's code.
  if (!import.meta.env.SSR) {
    void start({ input });
    return { routes, render: renderOnlyOnServer };
  }
  return {
    routes,
    render: (page: RenderInput): Promise<string> => {
      return renderPage({ input, page });
    },
  };
}

export { createApp, type CreateAppInput, type SetupInput, type WebEntry };
