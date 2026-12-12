import type { RouteLocationNormalized } from "vue-router";

// Where a page change leaves the scroll, as a browser does between pages:
// back, forward and a refresh return to where you were, a #hash goes to its
// element, a new page starts at the top, and so does dropping the #hash. The
// same page with a new query stays put.
type ScrollPosition = { top: number; left: number };
type ScrollTarget = false | ScrollPosition | { el: string; top: number };

// The space a page's CSS asks for above an element it scrolls to
// (scroll-margin-top), so a sticky header doesn't cover it. Vue Router
// ignores that CSS, so it gets the number as its offset; 0 off the browser.
type MarginAboveInput = { hash: string };
function marginAbove(input: MarginAboveInput): number {
  if (typeof document === "undefined") {
    return 0;
  }
  const element = document.getElementById(
    decodeURIComponent(input.hash.slice(1)),
  );
  if (element === null) {
    return 0;
  }
  const margin = parseFloat(getComputedStyle(element).scrollMarginTop);
  if (Number.isNaN(margin)) {
    return 0;
  }
  return margin;
}
// When the page is drawn, so a scroll to a saved spot or a #heading has
// something to land on. Vue Router asks where to scroll a tick after the
// route changes, but two things draw later: the first page, which VHS mounts
// only after the router is ready, and a .md page, which Comark draws inside a
// Suspense. Each holds the scroll until it's done; a plain Vue page holds
// nothing, so it scrolls at once. Nuxt waits for its page the same way.
const holds = { mounted: Promise.resolve(), drawing: Promise.resolve() };

// Holds the scroll until the app has mounted; call the result once it has.
function holdUntilMounted(): () => void {
  let release = (): void => {};
  holds.mounted = new Promise((resolve): void => {
    release = resolve;
  });
  return release;
}

// Holds the scroll until a page that draws late is drawn; call the result
// once it is (a Suspense's resolve). Off the browser, nothing to hold.
function holdUntilDrawn(): () => void {
  if (typeof window === "undefined") {
    return (): void => {};
  }
  let release = (): void => {};
  holds.drawing = new Promise((resolve): void => {
    release = resolve;
  });
  return release;
}

// Resolves once the app has mounted and the page has drawn.
async function pageDrawn(): Promise<void> {
  await holds.mounted;
  await holds.drawing;
}

// Three arguments, not one object: Vue Router calls it this way.
function scrollAsBrowsers(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  saved: ScrollPosition | null,
): Promise<ScrollTarget> | ScrollTarget {
  if (saved !== null) {
    return pageDrawn().then((): ScrollTarget => {
      return saved;
    });
  }
  if (to.hash !== "") {
    const hash = to.hash;
    return pageDrawn().then((): ScrollTarget => {
      return { el: hash, top: marginAbove({ hash }) };
    });
  }
  if (to.path === from.path && from.hash !== "") {
    return { top: 0, left: 0 }; // from a section back to the page: its top
  }
  if (to.path === from.path) {
    return false;
  }
  return { top: 0, left: 0 };
}

// Vue Router turns the browser's own scroll restoring off, to do it itself
// between pages. As the page unloads, give it back, so a refresh lands where
// you were, even at a #hash, as on any website; SvelteKit and Nuxt do the
// same. On pagehide, after Vue Router's own listener has saved the position,
// which it does only while restoring is still off. Back from the
// back/forward cache, the page is ours again.
function shareScrollWithBrowser(): void {
  window.addEventListener("pagehide", (): void => {
    history.scrollRestoration = "auto";
  });
  window.addEventListener("pageshow", (event: PageTransitionEvent): void => {
    if (event.persisted) {
      history.scrollRestoration = "manual";
    }
  });
}

export {
  holdUntilDrawn,
  holdUntilMounted,
  scrollAsBrowsers,
  shareScrollWithBrowser,
  type ScrollTarget,
};
