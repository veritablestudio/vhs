// @veritable/vhs/markdown: how a .md page renders. VHS's build parses each
// .md page with Comark and hands its document to MarkdownPage; apps don't
// import this themselves.
import { MarkdownDocument } from "@comark/vue";
import type { MarkdownDocument as ComarkDocument } from "comark";
import {
  defineComponent,
  h,
  resolveComponent,
  Suspense,
  type PropType,
  type VNode,
} from "vue";
import { RouterLink } from "vue-router";
import { seoFromFrontmatter } from "./frontmatter.ts";
import { useSeo } from "./seo.ts";

// Whether a link stays in the app: "/song/sunday", not "//cdn" or "https:".
type IsInAppInput = { href: string };
function isInApp(input: IsInAppInput): boolean {
  return input.href.startsWith("/") && !input.href.startsWith("//");
}

// A Markdown link: inside the app it's a RouterLink, so clicking switches
// pages in the browser; anywhere else it's a plain <a>.
const MarkdownLink = defineComponent({
  name: "MarkdownLink",
  inheritAttrs: false,
  props: { href: { type: String, required: true } },
  setup(props, { attrs, slots }) {
    return (): VNode => {
      if (isInApp({ href: props.href })) {
        return h(RouterLink, { ...attrs, to: props.href }, slots);
      }
      return h("a", { ...attrs, href: props.href }, slots.default?.());
    };
  },
});

// A .md page: its frontmatter as SEO tags, its content in <main>, or in the
// app's layout component when vhs({ markdown: { layout } }) names one.
const MarkdownPage = defineComponent({
  name: "MarkdownPage",
  props: {
    document: { type: Object as PropType<ComarkDocument>, required: true },
    layout: { type: String, default: undefined },
  },
  setup(props) {
    useSeo(seoFromFrontmatter({ frontmatter: props.document.frontmatter }));
    return (): VNode => {
      // Comark's renderer sets itself up asynchronously, so it hydrates only
      // inside a Suspense; without one the page would stay static.
      const content = h(Suspense, null, {
        default: () => {
          return h(MarkdownDocument, {
            value: props.document,
            components: { a: MarkdownLink },
          });
        },
      });
      if (props.layout === undefined) {
        return h("main", [content]);
      }
      const layout = resolveComponent(props.layout);
      return h(
        layout,
        { frontmatter: props.document.frontmatter },
        {
          default: (): VNode => {
            return content;
          },
        },
      );
    };
  },
});

export { MarkdownLink, MarkdownPage };
