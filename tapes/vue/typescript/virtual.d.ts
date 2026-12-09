// The module web() generates in memory, so the app can read web()'s settings
// from vite.config.ts. It only exists while the web() Vite plugin runs.
declare module "virtual:vhs/web" {
  import type { App } from "vue";

  // The site's address with no trailing slash, like "https://superbia.example".
  const siteOrigin: string;

  // Installs Nuxt UI and registers Comark's <Markdown> for every page.
  function installUi(app: App): void;

  export { installUi, siteOrigin };
}
