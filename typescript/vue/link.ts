// A .md page's links: to a page in the app, another site, or anything else.
import { defineComponent, h, type VNode } from "vue";
import { RouterLink } from "vue-router";

// Read by screen readers, never shown. Inline, since an app's Tailwind
// never sees VHS's files and wouldn't build an sr-only class for them.
const SCREEN_READER_ONLY =
  "position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border-width:0";

// Whether a link stays in the app: "/song/sunday" or "#the-band", not
// "//cdn" or "https:". A #heading link goes through the router too, so it
// saves where you were and a refresh brings you back there.
type IsInAppInput = { href: string };
function isInApp(input: IsInAppInput): boolean {
  if (input.href.startsWith("#")) {
    return true;
  }
  return input.href.startsWith("/") && !input.href.startsWith("//");
}

// Whether a link goes to another site: "https:", "http:" or "//cdn". Not
// "mailto:" or "tel:", which open an app, not a page.
type IsOtherSiteInput = { href: string };
function isOtherSite(input: IsOtherSiteInput): boolean {
  return /^(https?:)?\/\//i.test(input.href);
}

// A Markdown link: inside the app it's a RouterLink, so clicking switches
// pages in the browser. To another site it opens a new tab, so the reader
// keeps their place, and says so to screen readers (not to the page's
// Markdown copy). Anything else is a plain <a>.
const MarkdownLink = defineComponent({
  name: "MarkdownLink",
  inheritAttrs: false,
  props: { href: { type: String, required: true } },
  setup(props, { attrs, slots }) {
    return (): VNode => {
      if (isInApp({ href: props.href })) {
        return h(RouterLink, { ...attrs, to: props.href }, slots);
      }
      if (isOtherSite({ href: props.href })) {
        return h(
          "a",
          { ...attrs, href: props.href, target: "_blank", rel: "noopener" },
          [
            slots.default?.(),
            h(
              "span",
              { style: SCREEN_READER_ONLY, "data-no-md": "" },
              " (opens in a new tab)",
            ),
          ],
        );
      }
      return h("a", { ...attrs, href: props.href }, slots.default?.());
    };
  },
});

export { MarkdownLink };
