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
// Three arguments, not one object: Vue Router calls it this way.
function scrollAsBrowsers(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  saved: ScrollPosition | null,
): ScrollTarget {
  if (saved !== null) {
    return saved;
  }
  if (to.hash !== "") {
    return { el: to.hash, top: marginAbove({ hash: to.hash }) };
  }
  if (to.path === from.path && from.hash !== "") {
    return { top: 0, left: 0 }; // from a section back to the page: its top
  }
  if (to.path === from.path) {
    return false;
  }
  return { top: 0, left: 0 };
}

export { scrollAsBrowsers, type ScrollTarget };
