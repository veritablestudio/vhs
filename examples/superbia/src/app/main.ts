import { createApp } from "@veritable/vhs/vue";
import App from "./app.vue";
import { GUEST } from "./context.ts";
import "../ui/ui.css";

export default createApp({ app: App, context: GUEST });
