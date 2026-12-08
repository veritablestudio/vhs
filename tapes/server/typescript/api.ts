import { hc, type ClientResponse } from "hono/client";
import type { Hono } from "hono";
import { resultFromResponse } from "../../result/typescript/http.ts";
import {
  failure,
  type Result,
  type Success,
} from "../../result/typescript/index.ts";

// Hono's typed client for the app's API, at /api on the same site. Each
// route is a method: api.songs.$get(), api.songs[":slug"].$get({ param }).
// The type comes from src/server.ts: export type Api = typeof api.
type CreateApiInput = { baseUrl?: string };
function createApi<Api extends Hono>(
  input: CreateApiInput = {},
): ReturnType<typeof hc<Api>> {
  return hc<Api>(input.baseUrl ?? "/api");
}

// The value a route's Result carries on success.
type SuccessValue<Body> = Body extends Success<infer Value> ? Value : never;

// A call's response as a Result, typed from the route. Never throws: a
// network error or a body that isn't a Result becomes a failure too.
//   const songs = await resultFromCall({ call: api.songs.$get() });
//   if (!songs.ok) { ...songs.error.message }
type ResultFromCallInput<Body> = { call: Promise<ClientResponse<Body>> };
async function resultFromCall<Body>(
  input: ResultFromCallInput<Body>,
): Promise<Result<SuccessValue<Body>>> {
  let response: Response;
  try {
    response = (await input.call) as unknown as Response;
  } catch {
    return failure({ category: "unavailable", code: "networkError" });
  }
  const result = await resultFromResponse({ response });
  return result as Result<SuccessValue<Body>>;
}

export { createApi, resultFromCall };
