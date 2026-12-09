import { Hono } from "hono";
import { describe, expectTypeOf, it } from "vite-plus/test";
import { success, type Result } from "../result/index.ts";
import {
  createApi,
  resultFromCall,
  type CallInput,
  type CallResult,
} from "./client.ts";
import { jsonFromResult } from "../hono/server.ts";

const api = new Hono().get("/songs", (c) => {
  return jsonFromResult({
    c,
    result: success({ value: [{ slug: "sunday", title: "Sunday" }] }),
  });
});

describe("resultFromCall", () => {
  it("types the value from the route", () => {
    const client = createApi<typeof api>({ baseUrl: "/api" });
    const call = resultFromCall({ call: client.songs.$get() });
    expectTypeOf(call).resolves.toEqualTypeOf<
      Result<Array<{ slug: string; title: string }>>
    >();
  });
});

describe("CallInput and CallResult", () => {
  const songs = new Hono().get("/:slug", (c) => {
    return jsonFromResult({
      c,
      result: success({ value: { slug: c.req.param("slug") } }),
    });
  });
  const client = createApi<typeof songs>({ baseUrl: "/api/song" });

  it("flattens a route's params into one input", () => {
    expectTypeOf<CallInput<(typeof client)[":slug"]["$get"]>>().toEqualTypeOf<
      { slug: string } & Record<never, never> & Record<never, never>
    >();
  });

  it("is the route's own Result", () => {
    expectTypeOf<CallResult<(typeof client)[":slug"]["$get"]>>().toEqualTypeOf<
      Result<{ slug: string }>
    >();
  });
});
