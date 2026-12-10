import { createApp } from "@veritable/vhs/vue";
import App from "./app.vue";
import DocLayout from "../ui/component/DocLayout.vue";
import ProsePre from "../ui/component/ProsePre.vue";
import "../ui/ui.css";

export default createApp({
  app: App,
  setup: ({ app }): void => {
    app.component("DocLayout", DocLayout); // vhs({ markdown: { layout } }) wraps .md pages in it
    app.component("ProsePre", ProsePre); // Comark renders every code block through it
  },
});
