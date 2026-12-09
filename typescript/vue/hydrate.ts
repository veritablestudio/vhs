// A prerendered page arrives with HTML in #app for Vue to take over (hydrate).

// The bit of the page this reads, so tests can pass a stand-in.
type AppRoot = { childElementCount: number };

type ShouldHydrateInput = { root: AppRoot | null };
function shouldHydrate(input: ShouldHydrateInput): boolean {
  if (input.root === null) {
    return false;
  }
  return input.root.childElementCount > 0;
}

export { shouldHydrate };
