import type { Router } from "vue-router";

// Page changes as View Transitions: the browser snapshots the old page,
// the router swaps in the new one, and elements that share a
// view-transition-name (a card and the page it opens) glide between them.
// Browsers without the API just change pages. The first load and jumps
// within one page (#links) don't transition.

type InstallTransitionsInput = { router: Router };
function installTransitions(input: InstallTransitionsInput): void {
  if (!("startViewTransition" in document)) {
    return;
  }

  // Ends the current transition once the new page is on screen.
  let finish: (() => void) | undefined = undefined;
  let isFirstNavigation = true;

  input.router.beforeResolve((to, from): Promise<void> | undefined => {
    if (isFirstNavigation) {
      isFirstNavigation = false;
      return undefined;
    }
    if (to.path === from.path) {
      return undefined;
    }
    return new Promise((resolve): void => {
      document.startViewTransition((): Promise<void> => {
        resolve();
        return new Promise((done): void => {
          finish = done;
        });
      });
    });
  });

  input.router.afterEach(async (): Promise<void> => {
    await input.router.isReady();
    await new Promise((settled): void => {
      requestAnimationFrame((): void => {
        settled(undefined);
      });
    });
    finish?.();
    finish = undefined;
  });
}

export { installTransitions };
