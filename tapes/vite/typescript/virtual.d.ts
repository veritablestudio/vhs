// The app's src/main.ts, resolved by vhs() so VHS's prerender Worker can
// import it without knowing where the app lives.
declare module "virtual:vhs/entry" {
  import type { WebEntry } from "../../vue/typescript/app.ts";

  const entry: WebEntry;
  export default entry;
}
