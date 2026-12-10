import {
  computed,
  inject,
  onMounted,
  onServerPrefetch,
  ref,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from "vue";
import type { Result } from "../result/index.ts";

// Every answer the app has, by key: "song.list", or song.get's
// 'song.get {"slug":"sunday"}'. One store per app in the browser, and one
// per page while the build renders it.
type Store = { answers: Map<string, Result<unknown>> };

// Where createApp keeps the store, for useQuery to find.
const STORE_KEY: InjectionKey<Store> = Symbol("vhs:store");

// The id of the script tag a prerendered page carries its answers in.
const SAVED_ID = "vhs-data";

// A store, starting from the answers a page brought (or none).
type CreateStoreInput = { saved: Record<string, Result<unknown>> };
function createStore(input: CreateStoreInput): Store {
  return { answers: new Map(Object.entries(input.saved)) };
}

// The answers a prerendered page brought, read once as the app starts.
function savedAnswers(): Record<string, Result<unknown>> {
  const script = document.getElementById(SAVED_ID);
  if (script === null || script.textContent === null) {
    return {};
  }
  return JSON.parse(script.textContent) as Record<string, Result<unknown>>;
}

// The store's answers as a script tag for the page's HTML, or "" when there
// are none. "<" is escaped, so no answer can end the tag early.
type SavedScriptInput = { store: Store };
function savedScript(input: SavedScriptInput): string {
  if (input.store.answers.size === 0) {
    return "";
  }
  const json = JSON.stringify(Object.fromEntries(input.store.answers));
  return `<script type="application/json" id="${SAVED_ID}">${json.replace(/</g, "\\u003c")}</script>`;
}

// A generated client function, which knows its own key: song.list.key is
// "song.list".
type Query<Input, Value> = ((input: Input) => Promise<Result<Value>>) & {
  key: string;
};

// What useQuery asks: the client function, and its input when it takes one.
type UseQueryInput<Input, Value> = {
  query: Query<Input, Value>;
} & (undefined extends Input ? { input?: Input } : { input: Input });

// What a page gets back. loading: nothing to show yet. refreshing: showing
// an answer while a newer one is on its way.
type QueryState<Value> = {
  result: Ref<Result<Value> | undefined>;
  loading: ComputedRef<boolean>;
  refreshing: ComputedRef<boolean>;
  refresh: () => Promise<void>;
};

// The key for one call: the function's key, plus its input if it has one.
type QueryKeyInput = {
  key: string;
  input: unknown;
};
function queryKey(input: QueryKeyInput): string {
  if (input.input === undefined) {
    return input.key;
  }
  return `${input.key} ${JSON.stringify(input.input)}`;
}

// One client call's answer, kept in the store. While the build renders a
// page, it waits for the answer, which is saved into the HTML. In the
// browser it starts from the saved answer (or the last one it had), so the
// first draw matches the HTML, then asks again once the page is alive.
function useQuery<Input, Value>(
  input: UseQueryInput<Input, Value>,
): QueryState<Value> {
  const store = inject(STORE_KEY);
  if (store === undefined) {
    throw new Error("useQuery only works inside an app made by createApp.");
  }
  const callInput = (input as { input?: Input }).input as Input;
  const key = queryKey({ key: input.query.key, input: callInput });
  const result = shallowRef(
    store.answers.get(key) as Result<Value> | undefined,
  );
  const fetching = ref(false);

  async function refresh(): Promise<void> {
    fetching.value = true;
    const answer = await input.query(callInput);
    store?.answers.set(key, answer);
    result.value = answer;
    fetching.value = false;
  }

  onServerPrefetch(refresh); // the build waits for this before writing HTML
  onMounted((): void => {
    void refresh(); // after hydrating, so the first draw matched the HTML
  });

  return {
    result,
    loading: computed((): boolean => {
      return result.value === undefined;
    }),
    refreshing: computed((): boolean => {
      return fetching.value && result.value !== undefined;
    }),
    refresh,
  };
}

export {
  createStore,
  savedAnswers,
  savedScript,
  STORE_KEY,
  useQuery,
  type Query,
  type QueryState,
  type Store,
  type UseQueryInput,
};
