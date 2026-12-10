import { bindings, defineConfig } from "cf/config";

// One Worker: VHS's web Worker, serving the built pages. No API.
export default defineConfig({
  worker: {
    name: "vhs-docs",
    domains: ["vhs.blue"], // Cloudflare adds the DNS record and certificate on deploy
    compatibilityDate: "2026-11-23",
    entrypoint: "@veritable/vhs/web.worker",
    assets: { runWorkerFirst: ["/api/*"] },
    env: { ASSETS: bindings.assets() },
  },
});
