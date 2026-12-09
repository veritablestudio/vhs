import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

// An API with no web side: no pages, so no siteUrl.
export default defineConfig({
  plugins: [vhs()],
});
