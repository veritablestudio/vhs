import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

// vhs's docs: a web app with no API, built with the vhs in this repo.
export default defineConfig({
  plugins: [vhs({ siteUrl: "https://vhs.blue" })],
});
