import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

// A web app with no API: pages only.
export default defineConfig({
  plugins: [vhs({ siteUrl: "https://boho.example" })],
});
