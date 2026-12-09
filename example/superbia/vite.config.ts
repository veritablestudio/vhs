import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [vhs({ siteUrl: "https://superbia.example" })],
});
