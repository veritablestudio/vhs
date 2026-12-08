// Whether to hydrate: when a page was prerendered, its HTML is already in
// <div id="app">, and Vue takes it over instead of drawing it again. A
// page rendered in the browser arrives with an empty div (the shell).

// The bit of the page this looks at, so tests can pass a stand-in.
type AppRoot = { childElementCount: number };

type ShouldHydrateInput = { root: AppRoot | null };
function shouldHydrate(input: ShouldHydrateInput): boolean {
  if (input.root === null) {
    return false;
  }
  return input.root.childElementCount > 0;
}

export { shouldHydrate };
