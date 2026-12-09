// The types of virtual:vhs/web; a declaration file can only be referenced.
// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./virtual.d.ts" />
import { hasApi } from "virtual:vhs/web";
import { inject, ref, type InjectionKey, type Ref } from "vue";
import { resultFromResponse } from "../result/http.ts";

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
  let response: Response;
  try {
    response = await fetch("/api/context");
  } catch {
    return; // offline: stay the guest until the next load
  }
  const result = await resultFromResponse({ response });
  if (result.ok) {
    input.context.value = result.value;
  }
}

// The app's context, in any component: const context = useContext<Context>().
function useContext<AppContext>(): Ref<AppContext> {
  const context = inject(CONTEXT_KEY);
  if (context === undefined) {
    throw new Error("useContext only works inside an app made by createApp.");
  }
  return context as Ref<AppContext>;
}

export { CONTEXT_KEY, loadContext, startingContext, useContext };
