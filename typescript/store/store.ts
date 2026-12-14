import {
  computed,
  inject,
  onMounted,
  onServerPrefetch,
  onUnmounted,
  ref,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
  type Ref,
  type ShallowRef,
} from "vue";
import type { Result } from "../result/index.ts";
import type { ChannelsInput } from "../client/realtime.ts";

// One answer the store keeps, and how to ask for it again.
type Entry = {
  result: ShallowRef<Result<unknown> | undefined>;
  fetching: Ref<boolean>;
  running: Promise<void> | undefined; // the fetch in flight, shared
  fetchAgain: boolean; // a poke came while fetching: that answer may be old
  load: (() => Promise<Result<unknown>>) | undefined; // set by useQuery
  channels: Array<string>; // what this answer listens to: "song/30-90"
  watchers: number; // the pages and components showing it now
};

// Every answer the app has, by key: "song.list", or song.read's
// 'song.read {"slug":"sunday"}'. One store per app in the browser, and one
// per page while the build renders it. listen asks the socket to poke it
// about an answer's channels; the build has no socket.
type Store = {
  entries: Map<string, Entry>;
  listen: (input: ChannelsInput) => void;
};

// Where createApp keeps the store, for useQuery to find.
const STORE_KEY: InjectionKey<Store> = Symbol("vhs:store");

// The id of the script tag a prerendered page carries its answers in.
const SAVED_ID = "vhs-data";

// An entry with nothing asked yet, or with an answer a page brought.
type NewEntryInput = { result: Result<unknown> | undefined };
function newEntry(input: NewEntryInput): Entry {
  return {
    result: shallowRef(input.result),
    fetching: ref(false),
    running: undefined,
    fetchAgain: false,
    load: undefined,
    channels: [],
    watchers: 0,
  };
}

// While the build renders a page there's no socket to listen on.
function listenToNothing(): void {}

// A store, starting from the answers a page brought (or none), and how it
// listens for changes (nothing, while the build renders).
type CreateStoreInput = {
  saved: Record<string, Result<unknown>>;
  listen?: (input: ChannelsInput) => void;
};
function createStore(input: CreateStoreInput): Store {
  const entries = new Map<string, Entry>();
  for (const [key, result] of Object.entries(input.saved)) {
    entries.set(key, newEntry({ result }));
  }
  if (input.listen !== undefined) {
    return { entries, listen: input.listen };
  }
  return { entries, listen: listenToNothing };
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
  const answers: Record<string, Result<unknown>> = {};
  for (const [key, entry] of input.store.entries) {
    if (entry.result.value !== undefined) {
      answers[key] = entry.result.value;
    }
  }
  if (Object.keys(answers).length === 0) {
    return "";
  }
  const json = JSON.stringify(answers);
  return `<script type="application/json" id="${SAVED_ID}">${json.replace(/</g, "\\u003c")}</script>`;
}

// Asks until the answer is current: a poke during the fetch means the
// answer may predate the write, so it asks once more and keeps only that.
type FetchUntilCurrentInput = { entry: Entry };
async function fetchUntilCurrent(input: FetchUntilCurrentInput): Promise<void> {
  const entry = input.entry;
  if (entry.load === undefined) {
    return; // no page has asked for it yet, so nothing knows how
  }
  entry.fetching.value = true;
  entry.fetchAgain = true;
  while (entry.fetchAgain) {
    entry.fetchAgain = false;
    const answer = await entry.load();
    if (!entry.fetchAgain) {
      entry.result.value = answer;
    }
  }
  entry.fetching.value = false;
}

// Fetches an entry, or joins the fetch already in flight.
type FetchEntryInput = { entry: Entry };
function fetchEntry(input: FetchEntryInput): Promise<void> {
  const entry = input.entry;
  if (entry.running === undefined) {
    entry.running = fetchUntilCurrent({ entry }).finally((): void => {
      entry.running = undefined;
    });
  }
  return entry.running;
}

// Channels changed: answers on screen refetch now, one mid-fetch asks once
// more, and the rest refetch when they're shown again.
type PokedInput = {
  store: Store;
  channels: Array<string>;
};
function poked(input: PokedInput): void {
  for (const entry of input.store.entries.values()) {
    const listens = entry.channels.some((channel: string): boolean => {
      return input.channels.includes(channel);
    });
    if (!listens) {
      continue;
    }
    if (entry.running !== undefined) {
      entry.fetchAgain = true;
      continue;
    }
    if (entry.watchers > 0) {
      void fetchEntry({ entry });
    }
  }
}

// The socket (re)opened: pokes may have been missed while it was closed,
// so every answer on screen asks again. The rest ask when shown.
type RefetchShownInput = { store: Store };
function refetchShown(input: RefetchShownInput): void {
  for (const entry of input.store.entries.values()) {
    if (entry.watchers > 0) {
      void fetchEntry({ entry });
    }
  }
}

// A generated client function, which knows its key and channels:
// song.read.key is "song.read", and its channels are ["song/30-90"].
type Query<Input, Value> = ((input: Input) => Promise<Result<Value>>) & {
  key: string;
  channels: (input: Input) => Array<string>;
};

// What useQuery asks: the client function, its input when it takes one, and
// any channels to listen to beyond the ones the client names.
type UseQueryInput<Input, Value> = {
  query: Query<Input, Value>;
  channels?: Array<string>;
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
// first draw matches the HTML, then asks again once the page is alive, and
// again whenever one of its channels changes while it's on screen.
function useQuery<Input, Value>(
  input: UseQueryInput<Input, Value>,
): QueryState<Value> {
  const store = inject(STORE_KEY);
  if (store === undefined) {
    throw new Error("useQuery only works inside an app made by createApp.");
  }
  const callInput = (input as { input?: Input }).input as Input;
  const key = queryKey({ key: input.query.key, input: callInput });
  let entry = store.entries.get(key);
  if (entry === undefined) {
    entry = newEntry({ result: undefined });
    store.entries.set(key, entry);
  }
  const found = entry;
  found.load = (): Promise<Result<unknown>> => {
    return input.query(callInput);
  };
  found.channels = input.query.channels(callInput);
  if (input.channels !== undefined) {
    found.channels.push(...input.channels);
  }

  async function refresh(): Promise<void> {
    await fetchEntry({ entry: found });
  }

  onServerPrefetch(refresh); // the build waits for this before writing HTML
  onMounted((): void => {
    found.watchers += 1;
    store.listen({ channels: found.channels }); // pokes from now on
    void refresh(); // after hydrating, so the first draw matched the HTML
  });
  onUnmounted((): void => {
    found.watchers -= 1;
  });

  const result = found.result as ShallowRef<Result<Value> | undefined>;
  return {
    result,
    loading: computed((): boolean => {
      return result.value === undefined;
    }),
    refreshing: computed((): boolean => {
      return found.fetching.value && result.value !== undefined;
    }),
    refresh,
  };
}

export {
  createStore,
  poked,
  refetchShown,
  savedAnswers,
  savedScript,
  STORE_KEY,
  useQuery,
  type Query,
  type QueryState,
  type Store,
  type UseQueryInput,
};
