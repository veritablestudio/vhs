import { access } from "node:fs/promises";
import { join } from "node:path";
import type * as CloudflareVite from "@cloudflare/vite-plugin";
import { importFromApp } from "../../tapes/web/typescript/resolve.ts";
import {
  web,
  type NamedPlugin,
  type WebInput,
} from "../../tapes/web/typescript/vite.ts";

// The app's Worker; wrangler.jsonc's main points here too.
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

// VHS: the web tape, plus src/server.ts as the Worker when it exists.
type VhsInput = WebInput;
async function vhs(
  input: VhsInput,
): Promise<Array<NamedPlugin | Array<NamedPlugin>>> {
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
