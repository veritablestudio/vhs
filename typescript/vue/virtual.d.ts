// The module web() generates in memory, so the app can read web()'s settings
// from vite.config.ts. It only exists while the web() Vite plugin runs.
declare module "virtual:vhs/web" {
  // The site's address with no trailing slash, like "https://superbia.example".
  const siteOrigin: string;

  // Whether the app has an API Worker to ask for its context.
  const hasApi: boolean;

  // VHS's own version, like "0.1.0".
  const vhsVersion: string;

  export { hasApi, siteOrigin, vhsVersion };
}
