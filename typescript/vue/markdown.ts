// How a .md page renders. VHS's build parses each .md page with Comark and
// hands its document to MarkdownPage; exported from @veritable/vhs/vue.
import { MarkdownDocument } from "@comark/vue";
import type { MarkdownDocument as ComarkDocument } from "comark";
import {
  defineComponent,
  h,
  onBeforeUnmount,
  Suspense,
  type PropType,
  type VNode,
} from "vue";
import { seoFromFrontmatter } from "./frontmatter.ts";
import { MarkdownLink } from "./link.ts";
import { holdUntilDrawn } from "./scroll.ts";
import { useSeo } from "./seo.ts";

// One ## heading of a .md page: its text, and the id a link to it uses
// ("#the-band"). VHS's build lists a page's headings on its route's meta.
type MarkdownHeading = { id: string; text: string };

// What a .md page's route carries, typed for every app: read it from
// useRoute().meta. Vue Router extends RouteMeta by merging an interface.
declare module "vue-router" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- only an interface merges
  interface RouteMeta {
    title?: string;
    description?: string;
    headings?: Array<MarkdownHeading>;
  }
}

// A .md page: its frontmatter as SEO tags, and its content in <main>. To put
// it inside a sidebar or a header, wrap <RouterView /> in the app's own Vue.
const MarkdownPage = defineComponent({
  name: "MarkdownPage",
  props: {
    document: { type: Object as PropType<ComarkDocument>, required: true },
  },
  setup(props) {
    useSeo(seoFromFrontmatter({ frontmatter: props.document.frontmatter }));
    const drawn = holdUntilDrawn(); // a refresh or #heading scrolls once it's here
    onBeforeUnmount(drawn); // left before it drew: hold nothing up
    return (): VNode => {
      // Comark's renderer sets itself up asynchronously, so it hydrates only
      // inside a Suspense; without one the page would stay static.
      const content = h(
        Suspense,
        { onResolve: drawn },
        {
          default: () => {
            return h(MarkdownDocument, {
              value: props.document,
              components: { a: MarkdownLink },
            });
          },
        },
      );
      return h("main", [content]);
    };
  },
});

export { MarkdownLink, MarkdownPage, type MarkdownHeading };
