import { access } from "node:fs/promises";
import { join } from "node:path";
import type * as CloudflareVite from "@cloudflare/vite-plugin";
import type { PluginOption } from "vite";
import { importFromApp } from "../../tapes/web/typescript/resolve.ts";
import { web, type WebInput } from "../../tapes/web/typescript/vite.ts";

// Where the app's Worker lives. Its wrangler.jsonc points main here too.
const SERVER_ENTRY = "src/server.ts";

// Whether the app has a file, relative to its root.
type HasFileInput = {
  root: string;
  file: string;
};
async function hasFile(input: HasFileInput): Promise<boolean> {
  try {
    await access(join(input.root, input.file));
    return true;
  } catch {
    return false;
  }
}

// VHS, for vite.config.ts:
//   plugins: [vhs({ siteUrl: "https://superbia.example" })]
// The pages are the web tape: Vue, Nuxt UI, file-based routes, SSG and
// SPA, SEO. When the app has src/server.ts, Cloudflare's Vite plugin runs
// it as the Worker: in workerd during `vp dev`, and built next to the
// pages by `vp build`. Its settings live in the app's wrangler.jsonc.
type VhsInput = WebInput;
async function vhs(input: VhsInput): Promise<Array<PluginOption>> {
  const root = process.cwd();
  const plugins = await web(input);

  const hasServer = await hasFile({ root, file: SERVER_ENTRY });
  if (!hasServer) {
    return plugins;
  }
  const cloudflareVite = (await importFromApp({
    root,
    name: "@cloudflare/vite-plugin",
    subpath: ".",
  })) as typeof CloudflareVite;
  plugins.push(cloudflareVite.cloudflare());
  return plugins;
}

export { vhs, type VhsInput };
