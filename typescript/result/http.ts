import {
  APP_ERROR_CATEGORIES,
  type Result,
  success,
  failure,
  type AppErrorCategory,
} from "./result.ts";

// Server side: turns a Result into an HTTP Response, with the status from its category
type ResponseFromResultInput = {
  result: Result<unknown>;
};
function responseFromResult(input: ResponseFromResultInput): Response {
  if (!input.result.ok) {
    return Response.json(input.result, {
      status: APP_ERROR_CATEGORIES[input.result.error.category].status,
    });
  }
  return Response.json(input.result, {
    status: 200,
  });
}

// Client side: turns an HTTP Response back into a Result
// anything that isn't a valid Result beomces an invalidResponse failure
// value stays unknown, caller checks its shape
type ResultFromResponseInput = {
  response: Response;
};
async function resultFromResponse(
  input: ResultFromResponseInput,
): Promise<Result<unknown>> {
  let body: unknown;
  try {
    body = await input.response.json();
  } catch {
    return failure({ category: "unavailable", code: "invalidResponse" });
  }

  if (typeof body !== "object" || body === null) {
    return failure({ category: "internal", code: "invalidResponse" });
  }
  if (!("ok" in body) || typeof body.ok !== "boolean") {
    return failure({ category: "internal", code: "invalidResponse" });
  }
  // now we know body is an object with a boolean ok
  if (body.ok) {
    if ("value" in body) {
      return success({ value: body.value });
    }
    return success({ value: undefined });
  }
  // if ok is false
  if (
    !("error" in body) ||
    typeof body.error !== "object" ||
    body.error === null
  ) {
    return failure({ category: "internal", code: "invalidResponse" });
  }

  const error = body.error;
  if (
    !("category" in error) ||
    typeof error.category !== "string" ||
    !Object.hasOwn(APP_ERROR_CATEGORIES, error.category)
  ) {
    return failure({ category: "internal", code: "invalidResponse" });
  }
  if (!("code" in error) || typeof error.code !== "string") {
    return failure({ category: "internal", code: "invalidResponse" });
  }
  if (!("message" in error) || typeof error.message !== "string") {
    return failure({ category: "internal", code: "invalidResponse" });
  }

  return failure({
    category: error.category as AppErrorCategory, // Object.hasOwn does not narrow for TS so we use as
    code: error.code,
    message: error.message,
  });
}

export { responseFromResult, resultFromResponse };
