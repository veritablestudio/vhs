import { web } from "@veritable/vhs/web/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    web({
      siteUrl: "https://superbia.example",
      nuxtUi: { ui: { colors: { primary: "violet", neutral: "mauve" } } },
    }),
  ],
});
