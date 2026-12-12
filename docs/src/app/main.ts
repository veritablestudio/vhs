import { createApp } from "@veritable/vhs/vue";
import App from "./app.vue";
import ProsePre from "../ui/component/ProsePre.vue";
import "../ui/ui.css";

export default createApp({
  app: App,
  setup: ({ app }): void => {
    app.component("ProsePre", ProsePre); // Comark renders every code block through it
  },
});
