import { describe, expect, it } from "vite-plus/test";
import type { RouteLocationNormalized } from "vue-router";
import { scrollAsBrowsers } from "./scroll.ts";

// A route with just what the scroll looks at: its path and its #hash.
type PlaceInput = { path: string; hash?: string };
function place(input: PlaceInput): RouteLocationNormalized {
  let hash = "";
  if (input.hash !== undefined) {
    hash = input.hash;
  }
  return { path: input.path, hash } as RouteLocationNormalized;
}

describe("scrollAsBrowsers", () => {
  it("returns to where you were on back and forward", async () => {
    const saved = { top: 640, left: 0 };
    expect(
      await scrollAsBrowsers(
        place({ path: "/a" }),
        place({ path: "/b" }),
        saved,
      ),
    ).toEqual(saved);
  });

  it("goes to the heading a #hash names", async () => {
    expect(
      await scrollAsBrowsers(
        place({ path: "/doc/start", hash: "#make-the-app" }),
        place({ path: "/doc/start" }),
        null,
      ),
    ).toEqual({ el: "#make-the-app", top: 0 }); // no CSS outside a browser
  });

  it("starts a new page at the top", async () => {
    expect(
      await scrollAsBrowsers(
        place({ path: "/b" }),
        place({ path: "/a" }),
        null,
      ),
    ).toEqual({ top: 0, left: 0 });
  });

  it("goes to the top when a link drops the #hash", async () => {
    expect(
      await scrollAsBrowsers(
        place({ path: "/doc/start" }),
        place({ path: "/doc/start", hash: "#make-the-app" }),
        null,
      ),
    ).toEqual({ top: 0, left: 0 });
  });

  it("stays put on the same page with a new query", async () => {
    expect(
      await scrollAsBrowsers(
        place({ path: "/song" }),
        place({ path: "/song" }),
        null,
      ),
    ).toBe(false);
  });
});
