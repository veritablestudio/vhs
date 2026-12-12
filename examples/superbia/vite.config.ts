import { vhs } from "@veritable/vhs/vite";
import { defineConfig } from "vite-plus";
import { LOCAL_DATABASE_URL } from "./cloudflare.config.ts";

export default defineConfig({
  plugins: [
    vhs({
      siteUrl: "https://superbia.example",
      databaseUrl: LOCAL_DATABASE_URL, // tests copy their databases from it
    }),
  ],
});
