/// <reference types="vite/client" />
// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import type { VueHeadClient } from "@unhead/vue";
import { hasApi } from "virtual:vhs/web";
import { createHead as createBrowserHead } from "@unhead/vue/client";
import {
  createApp as createBrowserApp,
  createSSRApp,
  type App,
  type Component,
  type Ref,
} from "vue";
import {
  createMemoryHistory,
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
  type RouterScrollBehavior,
  type RouteRecordRaw,
} from "vue-router";
import { handleHotUpdate, routes } from "vue-router/auto-routes";
import { renderToString } from "vue/server-renderer";
import {
  injectApp,
  injectBody,
  injectHead,
  preloadLinks,
  type SsrManifest,
} from "./html.ts";
import { listenForChannels } from "../client/client.ts";
import { CONTEXT_CHANNEL, type ChannelsInput } from "../client/realtime.ts";
import {
  socketUrlForPage,
  startRealtime,
  type Realtime,
} from "../client/socket.ts";
import {
  createStore,
  poked,
  refetchShown,
  savedAnswers,
  savedScript,
  STORE_KEY,
  type Store,
} from "../store/store.ts";
import {
  CONTEXT_KEY,
  CONTEXT_KNOWN_KEY,
  followContext,
  loadContext,
  savedContext,
  startingContext,
} from "./context.ts";
import { shouldHydrate } from "./hydrate.ts";
import {
  holdUntilMounted,
  scrollAsBrowsers,
  shareScrollWithBrowser,
} from "./scroll.ts";

// What src/app/main.ts passes: the root component, the guest context from
// src/app/context.ts, setup for plugins, and scroll.
type SetupInput = {
  app: App;
  router: Router;
};
type CreateAppInput = {
  app: Component;
  context?: unknown; // the guest, until the API says who this is
  setup?: (input: SetupInput) => void | Promise<void>;
  scrollBehavior?: RouterScrollBehavior; // replaces scrollAsBrowsers
};

// src/main.ts's default export; the prerender lists routes and renders pages.
type RenderInput = {
  url: string;
  template: string;
  manifest: SsrManifest;
};
type WebEntry = {
  routes: ReadonlyArray<RouteRecordRaw>;
  render: (input: RenderInput) => Promise<string>;
};

// One app: Vue, head, router, then the app's setup, in that order.
type BuildInput = {
  input: CreateAppInput;
  head: VueHeadClient;
  history: RouterHistory;
  ssr: boolean;
  store: Store;
  savedContext: unknown; // the shell's context, when the page brought one
};
type Built = {
  app: App;
  router: Router;
  context: Ref<unknown>;
  known: Ref<boolean>;
};
async function build(input: BuildInput): Promise<Built> {
  let app = createBrowserApp(input.input.app);
  if (input.ssr) {
    app = createSSRApp(input.input.app);
  }
  app.use(input.head);
  const { context, known } = startingContext({
    guest: input.input.context,
    saved: input.savedContext,
  });
  app.provide(CONTEXT_KEY, context);
  app.provide(CONTEXT_KNOWN_KEY, known);
  app.provide(STORE_KEY, input.store);

  let scrollBehavior: RouterScrollBehavior = scrollAsBrowsers;
  if (input.input.scrollBehavior !== undefined) {
    scrollBehavior = input.input.scrollBehavior; // the app's own
  }
  const router = createRouter({
    history: input.history,
    routes,
    sensitive: true, // one URL per page
    scrollBehavior,
  });

  await input.input.setup?.({ app, router });
  app.use(router);
  return { app, router, context, known };
}

// The browser: hydrate a prerendered page or render the shell, then mount.
// With an API, the one socket starts too: every answer on screen listens
// for changes, and so does the context.
type StartInput = { input: CreateAppInput };
async function start(input: StartInput): Promise<void> {
  const hydrate = shouldHydrate({ root: document.getElementById("app") });
  let realtime: Realtime | undefined = undefined;
  const store = createStore({
    saved: savedAnswers(), // what the page was built with
    listen: (listenInput: ChannelsInput): void => {
      if (realtime !== undefined) {
        realtime.listen(listenInput);
      }
    },
  });
  if (hasApi) {
    realtime = startRealtime({
      url: socketUrlForPage({ pageUrl: location.href }),
      onOpened: (): void => {
        refetchShown({ store });
      },
    });
    realtime.listen({ channels: [CONTEXT_CHANNEL] });
  }
  listenForChannels({
    listener: (details: { channels: Array<string> }): void => {
      poked({ store, channels: details.channels }); // this app's own writes
    },
  });
  const built = await build({
    input: input.input,
    head: createBrowserHead(),
    history: createWebHistory(import.meta.env.BASE_URL),
    ssr: hydrate,
    store,
    savedContext: savedContext(),
  });
  if (import.meta.hot) {
    handleHotUpdate(built.router);
  }
  shareScrollWithBrowser();
  const mounted = holdUntilMounted(); // the first page's scroll waits for it
  await built.router.isReady();
  built.app.mount("#app");
  mounted();
  if (!built.known.value) {
    await loadContext({ context: built.context, known: built.known }); // after hydrating as the guest
  }
  followContext({ context: built.context, known: built.known });
}

// The prerender: one page to HTML, with its chunks and head tags.
type RenderPageInput = {
  input: CreateAppInput;
  page: RenderInput;
};
async function renderPage(input: RenderPageInput): Promise<string> {
  const { createHead, transformHtmlTemplate } =
    await import("@unhead/vue/server");
  const head = createHead();
  const store = createStore({ saved: {} });
  const built = await build({
    input: input.input,
    head,
    history: createMemoryHistory(),
    ssr: true,
    store,
    savedContext: undefined, // built pages are the same for everyone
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
  html = injectBody({ html, tags: savedScript({ store }) }); // the answers it was built with

  return transformHtmlTemplate(head, html);
}

// render in the browser, never called: only the prerender renders.
function renderOnlyOnServer(): Promise<string> {
  throw new Error("render only runs in the prerender.");
}

// The app for src/main.ts: export default createApp({ app: App }).
function createApp(input: CreateAppInput): WebEntry {
  if (!import.meta.env.SSR) {
    void start({ input });
    return { routes, render: renderOnlyOnServer }; // renderPage stays out
  }
  return {
    routes,
    render: (page: RenderInput): Promise<string> => {
      return renderPage({ input, page });
    },
  };
}

export { createApp, type CreateAppInput, type SetupInput, type WebEntry };
