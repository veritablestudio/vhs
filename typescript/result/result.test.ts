import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  APP_ERROR_CATEGORIES,
  failure,
  success,
  type Failure,
} from "./result.ts";

describe("success", () => {
  it("wraps the value with ok true", () => {
    const user = { id: "user_1" };
    const result = success({ value: user });
    expect(result).toEqual({ ok: true, value: { id: "user_1" } });
  });
  it("wraps the value with ok true when given a falsy value", () => {
    const user = 0;
    const result = success({ value: user });
    expect(result).toEqual({ ok: true, value: 0 });
  });
  it("wraps the value with ok true when given undefined", () => {
    const user = undefined;
    const result = success({ value: user });
    expect(result).toEqual({ ok: true, value: undefined });
  });
  it("wraps the value with the same object when given an object", () => {
    const user = { id: "user_1", name: "Frank" };
    const result = success({ value: user });
    expect(result.value).toBe(user);
  });
});

describe("failure", () => {
  it("wraps the error with ok false", () => {
    const result = failure({ category: "unauthorized" });
    expect(result).toEqual({
      ok: false,
      error: {
        category: "unauthorized",
        code: "unauthorized",
        message: "Please sign in.",
      },
    });
  });
  it("keeps the code and message it was given", () => {
    const result = failure({
      category: "internal",
      code: "bruh",
      message: "woah there",
    });
    expect(result).toEqual({
      ok: false,
      error: {
        category: "internal",
        code: "bruh",
        message: "woah there",
      },
    });
  });
  it("uses the default message when only a code was given", () => {
    const result = failure({
      category: "unauthorized",
      code: "userUnauthorized",
    });
    expect(result).toEqual({
      ok: false,
      error: {
        category: "unauthorized",
        code: "userUnauthorized",
        message: "Please sign in.",
      },
    });
  });
  it("throws on an unknown category", () => {
    const badCategoryFn = (): Failure => {
      return failure({
        // @ts-expect-error: not a category
        category: "oops",
      });
    };
    expect(badCategoryFn).toThrow();
  });
  it("throws on an inherited key string like toString", () => {
    const inheritedStringCategoryFn = (): Failure => {
      return failure({
        // @ts-expect-error: not a category
        category: "toString",
      });
    };
    expect(inheritedStringCategoryFn).toThrow();
  });
});

describe("the Swift categories", () => {
  it("match these, status, message and retry", async () => {
    const swift = await readFile(
      join(import.meta.dirname, "../../swift/result/result.swift"),
      "utf8",
    );
    for (const [category, info] of Object.entries(APP_ERROR_CATEGORIES)) {
      expect(swift).toContain(`case .${category}: ${info.status}`);
      expect(swift).toContain(
        `case .${category}: ${JSON.stringify(info.defaultMessage)}`,
      );
      expect(swift).toContain(`case .${category}: ${info.retryable}`);
    }
  });
});
