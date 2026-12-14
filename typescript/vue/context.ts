// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { hasApi } from "virtual:vhs/web";
import { inject, ref, type InjectionKey, type Ref } from "vue";
import {
  listenForChannels,
  requestContext,
  SAVED_CONTEXT_ID,
} from "../client/client.ts";
import { CONTEXT_CHANNEL } from "../client/realtime.ts";

// Where createApp keeps the app's context, and whether it's known yet, for
// useContext and useContextKnown to find.
const CONTEXT_KEY: InjectionKey<Ref<unknown>> = Symbol("vhs:context");
const CONTEXT_KNOWN_KEY: InjectionKey<Ref<boolean>> =
  Symbol("vhs:context-known");

// The context the page brought, or undefined when it brought none (a
// prerendered page, the same for everyone).
function savedContext(): unknown {
  const script = document.getElementById(SAVED_CONTEXT_ID);
  if (script === null || script.textContent === null) {
    return undefined;
  }
  return JSON.parse(script.textContent) as unknown;
}

// The context the app starts with, and whether it's known: the page's own
// when it brought one; else the guest from createApp (or {}), known only
// when there's no API to ask.
type StartingContext = {
  context: Ref<unknown>;
  known: Ref<boolean>;
};
type StartingContextInput = {
  guest: unknown;
  saved: unknown;
};
function startingContext(input: StartingContextInput): StartingContext {
  if (input.saved !== undefined) {
    return { context: ref(input.saved), known: ref(true) };
  }
  if (input.guest === undefined) {
    return { context: ref({}), known: ref(!hasApi) };
  }
  return { context: ref(input.guest), known: ref(!hasApi) };
}

// Asks the API who this is. Offline or failing, it stays the guest, and
// is known all the same: there's nothing better to wait for.
type LoadContextInput = {
  context: Ref<unknown>;
  known: Ref<boolean>;
};
async function loadContext(input: LoadContextInput): Promise<void> {
  if (!hasApi) {
    return;
  }
  const result = await requestContext();
  if (result.ok) {
    input.context.value = result.value;
  }
  input.known.value = true;
}

// Keeps the context current: refetched when anything names the context
// channel (this tab's sign-in, another tab's, a sign-out on another device
// through the socket), and when the tab comes back into view.
type FollowContextInput = {
  context: Ref<unknown>;
  known: Ref<boolean>;
};
function followContext(input: FollowContextInput): void {
  if (!hasApi) {
    return;
  }
  listenForChannels({
    listener: ({ channels }): void => {
      if (channels.includes(CONTEXT_CHANNEL)) {
        void loadContext({ context: input.context, known: input.known });
      }
    },
  });
  document.addEventListener("visibilitychange", (): void => {
    if (document.visibilityState === "visible") {
      void loadContext({ context: input.context, known: input.known });
    }
  });
}

// The app's context, in any component: const context = useContext<Context>().
function useContext<AppContext>(): Ref<AppContext> {
  const context = inject(CONTEXT_KEY);
  if (context === undefined) {
    throw new Error("useContext only works inside an app made by createApp.");
  }
  return context as Ref<AppContext>;
}

// Whether the context is who this really is yet, or still the guest it
// started as: a page that differs for signed-in people waits for it.
function useContextKnown(): Ref<boolean> {
  const known = inject(CONTEXT_KNOWN_KEY);
  if (known === undefined) {
    throw new Error(
      "useContextKnown only works inside an app made by createApp.",
    );
  }
  return known;
}

export {
  CONTEXT_KEY,
  CONTEXT_KNOWN_KEY,
  followContext,
  loadContext,
  savedContext,
  startingContext,
  useContext,
  useContextKnown,
};
