import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  configure,
  listenForChannels,
  request,
  requestContext,
  segment,
} from "./client.ts";

// What the fake network saw, and answers with.
type Sent = { url: string; init: RequestInit | undefined };
let sent: Array<Sent> = [];

// A fetch that records the request and answers with this body.
type AnswerInput = { body: unknown };
function answer(input: AnswerInput): typeof fetch {
  return async (url, init): Promise<Response> => {
    sent.push({ url: String(url), init });
    return Response.json(input.body);
  };
}

afterEach((): void => {
  sent = [];
  configure({ baseUrl: "", fetch: globalThis.fetch });
});

describe("request", () => {
  it("answers the route's Result", async () => {
    configure({ fetch: answer({ body: { ok: true, value: ["Sunday"] } }) });
    const result = await request<Array<string>>({
      method: "GET",
      path: "/api/song",
    });
    expect(result).toEqual({ ok: true, value: ["Sunday"] });
    expect(sent[0]?.url).toBe("/api/song");
    expect(sent[0]?.init?.method).toBe("GET");
  });

  it("sends a body as JSON, and leaves out an empty query value", async () => {
    configure({
      baseUrl: "https://superbia.example/",
      fetch: answer({ body: { ok: true } }),
    });
    await request({
      method: "POST",
      path: "/api/song",
      query: { draft: "yes", act: undefined },
      body: { title: "Sunday" },
    });
    expect(sent[0]?.url).toBe("https://superbia.example/api/song?draft=yes");
    expect(sent[0]?.init?.body).toBe('{"title":"Sunday"}');
    expect(sent[0]?.init?.headers).toEqual({
      "content-type": "application/json",
    });
  });

  it("answers a network error as unavailable, without throwing", async () => {
    configure({
      fetch: async (): Promise<Response> => {
        throw new TypeError("offline");
      },
    });
    const result = await request({ method: "GET", path: "/api/song" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.category).toBe("unavailable");
      expect(result.error.code).toBe("networkError");
    }
  });
});

describe("requestContext", () => {
  it("asks the API who this is", async () => {
    configure({
      fetch: answer({ body: { ok: true, value: { user: null } } }),
    });
    const result = await requestContext<{ user: null }>();
    expect(result).toEqual({ ok: true, value: { user: null } });
    expect(sent[0]?.url).toBe("/api/context");
  });
});

describe("segment", () => {
  it("keeps a slug with a slash as one path part", () => {
    expect(segment({ value: "seasons/love" })).toBe("seasons%2Flove");
  });
});

describe("listenForChannels", () => {
  it("hears the channels a response names, until it stops", async () => {
    configure({
      fetch: async (): Promise<Response> => {
        return Response.json(
          { ok: true },
          { headers: { "vhs-channels": "song,song/30-90" } },
        );
      },
    });
    const heard: Array<Array<string>> = [];
    const stop = listenForChannels({
      listener: (details: { channels: Array<string> }): void => {
        heard.push(details.channels);
      },
    });
    await request({ method: "POST", path: "/api/song" });
    stop();
    await request({ method: "POST", path: "/api/song" });
    expect(heard).toEqual([["song", "song/30-90"]]);
  });

  it("hears nothing when a response names no channels", async () => {
    configure({ fetch: answer({ body: { ok: true } }) });
    const heard: Array<Array<string>> = [];
    const stop = listenForChannels({
      listener: (details: { channels: Array<string> }): void => {
        heard.push(details.channels);
      },
    });
    await request({ method: "GET", path: "/api/song" });
    stop();
    expect(heard).toEqual([]);
  });
});
