import { describe, expect, it } from "vite-plus/test";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { success, type Result } from "../result/index.ts";
import {
  createStore,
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
    expect([...store.answers.keys()]).toEqual(['song.read {"slug":"sunday"}']);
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
