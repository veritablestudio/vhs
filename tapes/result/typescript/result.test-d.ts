import { describe, it, expectTypeOf } from "vite-plus/test";
import {
  failure,
  success,
  type Success,
  type Result,
  type Failure,
} from "./result.ts";

describe("types", () => {
  it("success keeps the value's type", () => {
    const result = success({ value: 42 });
    expectTypeOf(result).toEqualTypeOf<Success<number>>();
  });
  it("narrows to Success after checking ok", () => {
    const result = findUser();
    if (!result.ok) {
      expectTypeOf(result).toEqualTypeOf<Failure>();
      return;
    }
    expectTypeOf(result).toEqualTypeOf<Success<{ id: string }>>();
  });
  it("rejects an unknown category", () => {
    // @ts-expect-error: not a category
    failure({ category: "oops" });
  });
});

function findUser(): Result<{ id: string }> {
  const user = { id: "user_1" };
  return success({ value: user });
}
