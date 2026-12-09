import { describe, expect, it } from "vite-plus/test";
import { shouldHydrate } from "./hydrate.ts";

describe("shouldHydrate", () => {
  it("hydrates a page that arrived with HTML", () => {
    expect(shouldHydrate({ root: { childElementCount: 1 } })).toBe(true);
  });

  it("renders a page that arrived empty", () => {
    expect(shouldHydrate({ root: { childElementCount: 0 } })).toBe(false);
  });

  it("renders when there's no app element", () => {
    expect(shouldHydrate({ root: null })).toBe(false);
  });
});
