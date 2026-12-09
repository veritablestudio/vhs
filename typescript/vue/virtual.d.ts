// The module web() generates in memory, so the app can read web()'s settings
// from vite.config.ts. It only exists while the web() Vite plugin runs.
declare module "virtual:vhs/web" {
  // The site's address with no trailing slash, like "https://superbia.example".
  const siteOrigin: string;

  export { siteOrigin };
}
