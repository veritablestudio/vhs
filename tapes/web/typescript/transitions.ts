import type { Router } from "vue-router";

// Page changes as View Transitions, where the browser supports them.
type InstallTransitionsInput = { router: Router };
function installTransitions(input: InstallTransitionsInput): void {
  if (!("startViewTransition" in document)) {
    return;
  }

  let finish: (() => void) | undefined = undefined; // ends the transition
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
