import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

// VHS's docs: a web app with no API, built with the VHS in this repo.
export default defineConfig({
  plugins: [
    vhs({
      siteUrl: "https://vhs.blue",
      markdown: { layout: "DocLayout" }, // every .md page, inside the sidebar
    }),
  ],
});
