import { readFile } from "node:fs/promises";
import {
  parseMarkdown,
  type ComarkPlugin,
  type MarkdownDocument,
} from "comark";
import headingLinks from "comark/plugins/heading-links";
import shiki from "comark/plugins/shiki";
import titleDescription from "comark/plugins/title-description";
import toc from "comark/plugins/toc";
import { bundledThemes } from "shiki/themes";
import type { Plugin } from "vite";
import type { MarkdownHeading } from "../vue/markdown.ts";

// What an app can set for its .md pages, in vhs({ markdown }).
type MarkdownOptions = {
  plugins?: Array<ComarkPlugin>; // Comark plugins: footnotes, toc, math, ...
};

// Code highlighting, at build: GitHub's light and dark themes.
async function shikiPlugin(): Promise<ComarkPlugin> {
  const light = await bundledThemes["github-light"]();
  const dark = await bundledThemes["github-dark"]();
  return shiki({ themes: { light: light.default, dark: dark.default } });
}

// Each ##, ### and #### heading links to itself (<a href="#its-id">), so a
// reader can click one and share the URL. The # heading is the page title.
function linkedHeadings(): ComarkPlugin {
  return headingLinks({ tags: ["h2", "h3", "h4"] });
}

// The page's # heading, kept on the document's meta as its title, so a page
// writes its title once. The description isn't taken from the first
// paragraph: search results want a sentence written for them.
function headingTitle(): ReturnType<typeof titleDescription> {
  return titleDescription({ titleTag: "h1", descriptionTag: false });
}

// The ## headings, kept on the document's meta for the route's.
function sectionHeadings(): ReturnType<typeof toc> {
  return toc({ depth: 1 }); // Comark counts from h2: 1 means h2 alone
}

// A page's frontmatter with its title filled in from its # heading, unless
// the frontmatter sets its own (a shorter label for a sidebar, say).
type WithTitleInput = { document: MarkdownDocument };
function withTitle(input: WithTitleInput): Record<string, unknown> {
  const frontmatter = { ...input.document.frontmatter };
  const title = input.document.meta.title;
  if (typeof frontmatter.title !== "string" && typeof title === "string") {
    frontmatter.title = title;
  }
  return frontmatter;
}

// A page's ## headings, from what the toc plugin kept on its meta.
type HeadingsOfInput = { document: MarkdownDocument };
function headingsOf(input: HeadingsOfInput): Array<MarkdownHeading> {
  const toc = input.document.meta.toc as
    | { links?: Array<{ id: string; text: string }> }
    | undefined;
  if (toc === undefined || toc.links === undefined) {
    return [];
  }
  return toc.links.map((link): MarkdownHeading => {
    return { id: link.id, text: link.text };
  });
}

// What a .md page puts on its route's meta: its frontmatter, its title, and
// its ## headings. Any component reads them there (route.meta), so a sidebar
// or an index needs nothing passed to it.
type RouteMetaOfInput = { file: string };
async function routeMetaOf(
  input: RouteMetaOfInput,
): Promise<Record<string, unknown>> {
  const text = await readFile(input.file, "utf8");
  const document = await parseMarkdown(text, {
    plugins: [headingTitle(), sectionHeadings()],
  });
  return { ...withTitle({ document }), headings: headingsOf({ document }) };
}

// The module a .md page becomes: its document, parsed and highlighted at
// build, rendered by MarkdownPage in the browser and the prerender.
type PageModuleInput = { document: unknown };
function pageModule(input: PageModuleInput): string {
  return [
    'import { defineComponent, h } from "vue";',
    'import { MarkdownPage } from "@veritable/vhs/vue";',
    `const document = ${JSON.stringify(input.document)};`,
    "export default defineComponent({",
    "  setup() {",
    "    return () => h(MarkdownPage, { document });",
    "  },",
    "});",
    "",
  ].join("\n");
}

// The plugin that makes every .md file a page.
type MarkdownPluginInput = { options?: MarkdownOptions };
function markdownPlugin(input: MarkdownPluginInput): Plugin {
  let appPlugins: Array<ComarkPlugin> = [];
  if (input.options !== undefined && input.options.plugins !== undefined) {
    appPlugins = input.options.plugins;
  }
  let highlight: Promise<ComarkPlugin> | undefined = undefined;

  return {
    name: "vhs:markdown",
    enforce: "pre",
    load: async (id: string): Promise<string | null> => {
      const file = id.split("?")[0];
      if (file === undefined || !file.endsWith(".md")) {
        return null;
      }
      if (highlight === undefined) {
        highlight = shikiPlugin(); // loaded once, on the first .md page
      }
      const source = await readFile(file, "utf8");
      const document = await parseMarkdown(source, {
        plugins: [
          await highlight,
          linkedHeadings(),
          headingTitle(),
          ...appPlugins,
        ],
      });
      document.frontmatter = withTitle({ document });
      return pageModule({ document });
    },
  };
}

export { markdownPlugin, pageModule, routeMetaOf, type MarkdownOptions };
