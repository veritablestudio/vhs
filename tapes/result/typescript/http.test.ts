import { expect, it, describe } from "vite-plus/test";
import { failure, success } from "./result.ts";
import { responseFromResult, resultFromResponse } from "./http.ts";

describe("responseFromResult", () => {
  it("uses the category's status for a failure", async () => {
    const result = failure({ category: "notFound" });
    const response = responseFromResult({ result });

    expect(response.status).toEqual(404);
    expect(await response.json()).toEqual(result);
  });
  it("uses 200 for a success", async () => {
    const user = { id: "user_1" };
    const result = success({ value: user });
    const response = responseFromResult({ result });

    expect(response.status).toEqual(200);
    expect(await response.json()).toEqual(result);
  });
});

describe("resultFromResponse", () => {
  it("returns unavailable when body is not JSON", async () => {
    const response = new Response("asdf");
    const result = await resultFromResponse({ response });
    expect(result).toEqual(
      failure({ category: "unavailable", code: "invalidResponse" }),
    );
  });

  describe("rejects a body that", () => {
    it("is not object", async () => {
      const response = new Response(JSON.stringify("asdf"));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("is null", async () => {
      const response = new Response(JSON.stringify(null));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has no ok", async () => {
      const user = { id: "user_1" };
      const response = new Response(JSON.stringify({ value: user }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has non-boolean ok", async () => {
      const user = { id: "user_1" };
      const response = new Response(
        JSON.stringify({ ok: "asdd", value: user }),
      );
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
  });

  describe("on success", () => {
    it("returns value", async () => {
      const user = { id: "user_1" };
      const response = new Response(JSON.stringify({ ok: true, value: user }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(success({ value: user }));
    });
    it("returns undefined when no value", async () => {
      const response = new Response(JSON.stringify({ ok: true }));
      const result = await resultFromResponse({ response });
      expect(result).toStrictEqual(success({ value: undefined }));
    });
  });

  describe("on failure, rejects an error that", () => {
    it("is missing", async () => {
      const response = new Response(JSON.stringify({ ok: false }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });

    it("is not object", async () => {
      const response = new Response(
        JSON.stringify({ ok: false, error: "asdf" }),
      );
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("is null", async () => {
      const response = new Response(JSON.stringify({ ok: false, error: null }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });

    it("has no category", async () => {
      const error = { code: "x", message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has non-string category", async () => {
      const error = { category: 0, code: "x", message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has invalid category", async () => {
      const error = { category: "cool", code: "x", message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has an inherited category like toString", async () => {
      const error = { category: "toString", code: "x", message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });

    it("has no code", async () => {
      const error = { category: "conflict", message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has non-string code", async () => {
      const error = { category: "conflict", code: 0, message: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });

    it("has no message", async () => {
      const error = { category: "conflict", code: "x" };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
    it("has non-string message", async () => {
      const error = { category: "conflict", code: "x", message: 0 };
      const response = new Response(JSON.stringify({ ok: false, error }));
      const result = await resultFromResponse({ response });
      expect(result).toEqual(
        failure({ category: "internal", code: "invalidResponse" }),
      );
    });
  });

  it("returns the server's error when it's valid", async () => {
    const error = {
      category: "conflict",
      code: "alreadyExists",
      message: "This user already exists.",
    };
    const response = new Response(JSON.stringify({ ok: false, error }));
    const result = await resultFromResponse({ response });
    expect(result).toEqual(
      failure({
        category: "conflict",
        code: "alreadyExists",
        message: "This user already exists.",
      }),
    );
  });
});

describe("round trip", () => {
  it("keeps a success", async () => {
    const user = { id: "user_1" };
    const result = success({ value: user });
    const response = responseFromResult({ result });
    expect(await resultFromResponse({ response })).toEqual(result);
  });
  it("keeps a failure", async () => {
    const result = failure({ category: "notFound", code: "threadNotFound" });
    const response = responseFromResult({ result });
    expect(await resultFromResponse({ response })).toEqual(result);
  });
});
