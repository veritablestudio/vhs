import { describe, expect, it } from "vite-plus/test";
import { decodeContext, encodeContext } from "./context.ts";

type Context = { user: { id: string; name: string } | null };

describe("encodeContext and decodeContext", () => {
  it("carry a context through header text, any name included", () => {
    const context: Context = {
      user: { id: "user_1", name: "Jonathan Lärson" },
    };
    const text = encodeContext({ context });
    expect(new Headers({ "x-vhs-context": text }).get("x-vhs-context")).toBe(
      text,
    );
    expect(decodeContext<Context>({ text })).toEqual(context);
  });

  it("decode a missing header as undefined", () => {
    expect(decodeContext({ text: null })).toBeUndefined();
  });

  it("decode broken text as undefined", () => {
    expect(decodeContext({ text: "%E0%A4%A" })).toBeUndefined();
    expect(decodeContext({ text: "not json" })).toBeUndefined();
  });
});
