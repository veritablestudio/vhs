import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    vhs({
      siteUrl: "https://superbia.example",
      nuxtUi: { ui: { colors: { primary: "violet", neutral: "mauve" } } },
    }),
  ],
});
