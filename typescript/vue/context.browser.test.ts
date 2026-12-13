// @vitest-environment jsdom
import { ref } from "vue";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { configure, request } from "../client/client.ts";
import { followContext } from "./context.ts";

// The API's answers: who this is, and a write that names some channels.
type Fake = { user: string | null; asked: number };
type FakeApiInput = { fake: Fake; channels: string };
function fakeApi(input: FakeApiInput): typeof fetch {
  return async (url): Promise<Response> => {
    if (String(url) === "/api/context") {
      input.fake.asked = input.fake.asked + 1;
      return Response.json({ ok: true, value: { user: input.fake.user } });
    }
    return Response.json(
      { ok: true, value: null },
      { headers: { "vhs-channels": input.channels } },
    );
  };
}

// Lets the refetch a listener started finish.
async function settle(): Promise<void> {
  await new Promise((resolve): void => {
    setTimeout(resolve, 0);
  });
}

afterEach((): void => {
  configure({ fetch: globalThis.fetch });
});

describe("followContext", () => {
  it("refetches who this is when a response names the context channel", async () => {
    const fake: Fake = { user: null, asked: 0 };
    configure({ fetch: fakeApi({ fake, channels: "context" }) });
    const context = ref<unknown>({ user: null });
    followContext({ context });
    fake.user = "Jon";
    await request({ method: "POST", path: "/api/auth/session" });
    await settle();
    expect(context.value).toEqual({ user: "Jon" });
  });

  it("leaves it alone when a response names other channels", async () => {
    const fake: Fake = { user: null, asked: 0 };
    configure({ fetch: fakeApi({ fake, channels: "song" }) });
    const context = ref<unknown>({ user: null });
    followContext({ context });
    await request({ method: "POST", path: "/api/song" });
    await settle();
    expect(fake.asked).toBe(0);
  });

  it("refetches when the tab comes back, since it may have changed elsewhere", async () => {
    const fake: Fake = { user: "Jon", asked: 0 };
    configure({ fetch: fakeApi({ fake, channels: "" }) });
    const context = ref<unknown>({ user: null });
    followContext({ context });
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(context.value).toEqual({ user: "Jon" });
  });
});
