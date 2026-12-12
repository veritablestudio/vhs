// @vitest-environment jsdom
import { describe, expect, it } from "vite-plus/test";
import type { RouteLocationNormalized } from "vue-router";
import {
  holdUntilDrawn,
  holdUntilMounted,
  scrollAsBrowsers,
  shareScrollWithBrowser,
} from "./scroll.ts";

// A route with just what the scroll looks at: its path and its #hash.
type PlaceInput = { path: string; hash: string };
function place(input: PlaceInput): RouteLocationNormalized {
  return { path: input.path, hash: input.hash } as RouteLocationNormalized;
}

describe("shareScrollWithBrowser", () => {
  it("gives scrolling back to the browser as the page unloads", () => {
    history.scrollRestoration = "manual"; // as Vue Router leaves it
    shareScrollWithBrowser();
    window.dispatchEvent(new Event("pagehide"));
    expect(history.scrollRestoration).toBe("auto");
  });

  it("takes it again when the page comes back from the back/forward cache", () => {
    history.scrollRestoration = "auto";
    shareScrollWithBrowser();
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
    expect(history.scrollRestoration).toBe("manual");
  });

  it("leaves it alone on a fresh load", () => {
    history.scrollRestoration = "auto";
    shareScrollWithBrowser();
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: false }),
    );
    expect(history.scrollRestoration).toBe("auto");
  });
});

describe("scrollAsBrowsers, in the browser", () => {
  const to = place({ path: "/doc/start", hash: "#make-the-app" });
  const from = place({ path: "/doc/start", hash: "" });

  it("goes to a #heading only once a page that draws late is drawn", async () => {
    const drawn = holdUntilDrawn();
    let landed = false;
    const target = Promise.resolve(scrollAsBrowsers(to, from, null)).then(
      (): void => {
        landed = true;
      },
    );
    await Promise.resolve();
    expect(landed).toBe(false); // still drawing
    drawn();
    await target;
    expect(landed).toBe(true);
  });

  it("waits for the app to mount on the first page", async () => {
    const mounted = holdUntilMounted();
    let landed = false;
    const saved = { top: 900, left: 0 };
    const target = Promise.resolve(scrollAsBrowsers(to, from, saved)).then(
      (): void => {
        landed = true;
      },
    );
    await Promise.resolve();
    expect(landed).toBe(false); // not mounted yet
    mounted();
    await target;
    expect(landed).toBe(true);
  });

  it("goes at once when nothing is drawing", async () => {
    expect(await scrollAsBrowsers(to, from, null)).toEqual({
      el: "#make-the-app",
      top: 0,
    });
  });
});
