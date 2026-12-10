import { readFile } from "node:fs/promises";
import { parseMarkdown, type ComarkPlugin } from "comark";
import headingLinks from "comark/plugins/heading-links";
import shiki from "comark/plugins/shiki";
import { bundledThemes } from "shiki/themes";
import type { Plugin } from "vite";

// What an app can set for its .md pages, in vhs({ markdown }).
type MarkdownOptions = {
  plugins?: Array<ComarkPlugin>; // Comark plugins: footnotes, toc, math, ...
  layout?: string; // a globally registered component that wraps every .md page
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

// A .md page's frontmatter, for its route's meta.
type FrontmatterOfInput = { file: string };
async function frontmatterOf(
  input: FrontmatterOfInput,
): Promise<Record<string, unknown>> {
  const text = await readFile(input.file, "utf8");
  const document = await parseMarkdown(text);
  return document.frontmatter;
}

// The module a .md page becomes: its document, parsed and highlighted at
// build, rendered by MarkdownPage in the browser and the prerender.
type PageModuleInput = {
  document: unknown;
  layout: string | undefined;
};
function pageModule(input: PageModuleInput): string {
  const props = ["document"];
  if (input.layout !== undefined) {
    props.push(`layout: ${JSON.stringify(input.layout)}`);
  }
  return [
    'import { defineComponent, h } from "vue";',
    'import { MarkdownPage } from "@veritable/vhs/vue";',
    `const document = ${JSON.stringify(input.document)};`,
    "export default defineComponent({",
    "  setup() {",
    `    return () => h(MarkdownPage, { ${props.join(", ")} });`,
    "  },",
    "});",
    "",
  ].join("\n");
}

// The plugin that makes every .md file a page.
type MarkdownPluginInput = { options?: MarkdownOptions };
function markdownPlugin(input: MarkdownPluginInput): Plugin {
  let appPlugins: Array<ComarkPlugin> = [];
  let layout: string | undefined = undefined;
  if (input.options !== undefined) {
    if (input.options.plugins !== undefined) {
      appPlugins = input.options.plugins;
    }
    layout = input.options.layout;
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
        plugins: [await highlight, linkedHeadings(), ...appPlugins],
      });
      return pageModule({ document, layout });
    },
  };
}

export { frontmatterOf, markdownPlugin, pageModule, type MarkdownOptions };
