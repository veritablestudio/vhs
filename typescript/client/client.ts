import {
  hc,
  type ClientResponse,
  type InferRequestType,
  type InferResponseType,
} from "hono/client";
import type { Hono } from "hono";
import { resultFromResponse } from "../result/http.ts";
import { failure, type Result, type Success } from "../result/index.ts";

// Hono's typed client for one domain's routes: api[":slug"].$get().
type CreateApiInput = { baseUrl: string };
function createApi<Api extends Hono>(
  input: CreateApiInput,
): ReturnType<typeof hc<Api>> {
  return hc<Api>(input.baseUrl);
}

// The value a route's Result carries on success.
type SuccessValue<Body> = Body extends Success<infer Value> ? Value : never;

// What a generated client function takes: the route's path params, query and
// JSON body, as one object, like song.get({ slug }).
type Part<Request, Key extends string> =
  Request extends Record<Key, infer Value> ? Value : Record<never, never>;
type CallInput<Endpoint> = Part<InferRequestType<Endpoint>, "param"> &
  Part<InferRequestType<Endpoint>, "query"> &
  Part<InferRequestType<Endpoint>, "json">;

// What a generated client function returns: the route's own Result.
type CallResult<Endpoint> = Result<SuccessValue<InferResponseType<Endpoint>>>;

// A call's response as a typed Result; network errors become failures too.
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

export { createApi, resultFromCall, type CallInput, type CallResult };
