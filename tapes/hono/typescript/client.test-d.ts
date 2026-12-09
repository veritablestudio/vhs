import { Hono } from "hono";
import { describe, expectTypeOf, it } from "vite-plus/test";
import { success, type Result } from "../../result/typescript/index.ts";
import { createApi, resultFromCall } from "./client.ts";
import { jsonFromResult } from "./server.ts";

const api = new Hono().get("/songs", (context) => {
  return jsonFromResult({
    context,
    result: success({ value: [{ slug: "sunday", title: "Sunday" }] }),
  });
});

describe("resultFromCall", () => {
  it("types the value from the route", () => {
    const client = createApi<typeof api>();
    const call = resultFromCall({ call: client.songs.$get() });
    expectTypeOf(call).resolves.toEqualTypeOf<
      Result<Array<{ slug: string; title: string }>>
    >();
  });
});
