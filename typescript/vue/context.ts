// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { hasApi } from "virtual:vhs/web";
import { inject, ref, type InjectionKey, type Ref } from "vue";
import { listenForChannels, requestContext } from "../client/client.ts";

// Where createApp keeps the app's context, for useContext to find.
const CONTEXT_KEY: InjectionKey<Ref<unknown>> = Symbol("vhs:context");

// The context the app starts with: the guest from createApp, or {}.
type StartingContextInput = { guest: unknown };
function startingContext(input: StartingContextInput): Ref<unknown> {
  if (input.guest === undefined) {
    return ref({});
  }
  return ref(input.guest);
}

// Asks the API who this is, and keeps the guest if it can't say.
type LoadContextInput = { context: Ref<unknown> };
async function loadContext(input: LoadContextInput): Promise<void> {
  if (!hasApi) {
    return;
  }
  const result = await requestContext(); // offline or failing: stay the guest
  if (result.ok) {
    input.context.value = result.value;
  }
}

// The channel that means "who this is changed": signing in or out,
// switching organization, editing a profile. Publishing it refetches.
const CONTEXT_CHANNEL = "context";

// Keeps the context current: refetched when a response names the context
// channel, and when the tab comes back, since it may have changed elsewhere.
type FollowContextInput = { context: Ref<unknown> };
function followContext(input: FollowContextInput): void {
  if (!hasApi) {
    return;
  }
  listenForChannels({
    listener: ({ channels }): void => {
      if (channels.includes(CONTEXT_CHANNEL)) {
        void loadContext({ context: input.context });
      }
    },
  });
  document.addEventListener("visibilitychange", (): void => {
    if (document.visibilityState === "visible") {
      void loadContext({ context: input.context });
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

export {
  CONTEXT_CHANNEL,
  CONTEXT_KEY,
  followContext,
  loadContext,
  startingContext,
  useContext,
};
