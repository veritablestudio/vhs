// @vitest-environment jsdom
import { describe, expect, it } from "vite-plus/test";
import { createApp, createSSRApp, defineComponent, h, nextTick } from "vue";
import { renderToString } from "vue/server-renderer";
import { success, type Result } from "../result/index.ts";
import {
  createStore,
  poked,
  refetchShown,
  savedScript,
  STORE_KEY,
  useQuery,
  type Store,
} from "./store.ts";

// A client function the way the generator writes one, counting its calls.
let calls = 0;
function read(input: { slug: string }): Promise<Result<string>> {
  calls += 1;
  return Promise.resolve(success({ value: `Song ${input.slug}` }));
}
read.key = "song.read";
read.channels = (input: { slug: string }): Array<string> => {
  return [`song/${input.slug}`];
};

// Renders a page that asks for one song, the way the build does.
type RenderInput = { store: Store };
async function render(input: RenderInput): Promise<string> {
  const page = defineComponent({
    setup() {
      const { result, loading } = useQuery({
        query: read,
        input: { slug: "sunday" },
      });
      return (): ReturnType<typeof h> => {
        if (loading.value || result.value === undefined || !result.value.ok) {
          return h("p", "Loading");
        }
        return h("p", result.value.value);
      };
    },
  });
  const app = createSSRApp(page);
  app.provide(STORE_KEY, input.store);
  return await renderToString(app);
}

describe("useQuery while building a page", () => {
  it("waits for the answer, and keeps it by key with its input", async () => {
    calls = 0;
    const store = createStore({ saved: {} });
    expect(await render({ store })).toBe("<p>Song sunday</p>");
    expect(calls).toBe(1);
    expect([...store.entries.keys()]).toEqual(['song.read {"slug":"sunday"}']);
  });
});

describe("savedScript", () => {
  it("writes the answers as JSON in a script tag", () => {
    const store = createStore({
      saved: { "song.list": success({ value: [] }) },
    });
    expect(savedScript({ store })).toBe(
      '<script type="application/json" id="vhs-data">{"song.list":{"ok":true,"value":[]}}</script>',
    );
  });

  it("escapes <, so an answer can't end the tag", () => {
    const store = createStore({
      saved: { "song.list": success({ value: "</script><b>" }) },
    });
    expect(savedScript({ store })).not.toContain("</script><b>");
    expect(savedScript({ store })).toContain("\\u003c/script>");
  });

  it("writes nothing when the page asked for nothing", () => {
    expect(savedScript({ store: createStore({ saved: {} }) })).toBe("");
  });
});

// A song whose answers the test hands out one at a time, by hand.
type Waiting = { answer: (value: string) => void };
let waiting: Array<Waiting> = [];
function slowRead(): Promise<Result<string>> {
  return new Promise((resolve): void => {
    waiting.push({
      answer: (value: string): void => {
        resolve(success({ value }));
      },
    });
  });
}
slowRead.key = "song.read";
slowRead.channels = (): Array<string> => {
  return ["song/sunday"];
};

// Mounts a browser page that shows slowRead's answer.
type MountInput = { store: Store };
function mount(input: MountInput): HTMLElement {
  const page = defineComponent({
    setup() {
      const { result } = useQuery({ query: slowRead });
      return (): ReturnType<typeof h> => {
        if (result.value === undefined || !result.value.ok) {
          return h("p", "Loading");
        }
        return h("p", result.value.value);
      };
    },
  });
  const root = document.createElement("div");
  const app = createApp(page);
  app.provide(STORE_KEY, input.store);
  app.mount(root);
  return root;
}

// Lets every waiting promise and Vue update run.
async function settle(): Promise<void> {
  await new Promise((resolve): void => {
    setTimeout(resolve, 0);
  });
  await nextTick();
}

describe("useQuery when channels change", () => {
  it("refetches an answer on screen when its channel is poked", async () => {
    waiting = [];
    const store = createStore({ saved: {} });
    const root = mount({ store });
    waiting.shift()?.answer("Sunday");
    await settle();
    expect(root.textContent).toBe("Sunday");

    poked({ store, channels: ["song", "song/sunday"] });
    expect(waiting.length).toBe(1);
    waiting.shift()?.answer("Sunday, revised");
    await settle();
    expect(root.textContent).toBe("Sunday, revised");
  });

  it("ignores channels it doesn't listen to", async () => {
    waiting = [];
    const store = createStore({ saved: {} });
    mount({ store });
    waiting.shift()?.answer("Sunday");
    await settle();
    poked({ store, channels: ["song", "song/30-90"] });
    expect(waiting.length).toBe(0);
  });

  it("asks again when poked mid-fetch, and keeps only the newer answer", async () => {
    waiting = [];
    const store = createStore({ saved: {} });
    const root = mount({ store });
    poked({ store, channels: ["song/sunday"] }); // the write lands mid-fetch
    waiting.shift()?.answer("Sunday, before the write");
    await settle();
    expect(root.textContent).toBe("Loading");
    expect(waiting.length).toBe(1);
    waiting.shift()?.answer("Sunday, after the write");
    await settle();
    expect(root.textContent).toBe("Sunday, after the write");
  });

  it("shares one fetch between two pages asking the same thing", async () => {
    waiting = [];
    const store = createStore({ saved: {} });
    mount({ store });
    mount({ store });
    expect(waiting.length).toBe(1);
  });
});

describe("useQuery and the socket", () => {
  it("asks the socket for an answer's channels once it's shown", async () => {
    waiting = [];
    const heard: Array<Array<string>> = [];
    const store = createStore({
      saved: {},
      listen: (details: { channels: Array<string> }): void => {
        heard.push(details.channels);
      },
    });
    mount({ store });
    await settle();
    expect(heard).toEqual([["song/sunday"]]);
  });

  it("refetches what's on screen when the socket opens again", async () => {
    waiting = [];
    const store = createStore({ saved: {} });
    const root = mount({ store });
    waiting.shift()?.answer("Sunday");
    await settle();
    refetchShown({ store });
    expect(waiting.length).toBe(1);
    waiting.shift()?.answer("Sunday, missed while offline");
    await settle();
    expect(root.textContent).toBe("Sunday, missed while offline");
  });
});
