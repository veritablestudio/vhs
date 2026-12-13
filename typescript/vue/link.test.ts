import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { describe, expect, it } from "vite-plus/test";
import { MarkdownLink } from "./link.ts";

// A Markdown link as the server renders it, with "Boho" as its text.
type LinkHtmlInput = { href: string };
async function linkHtml(input: LinkHtmlInput): Promise<string> {
  const app = createSSRApp({
    render: () => {
      return h(MarkdownLink, { href: input.href }, () => {
        return "Boho";
      });
    },
  });
  return await renderToString(app);
}

describe("MarkdownLink", () => {
  it("opens another site in a new tab, and tells screen readers", async () => {
    const html = await linkHtml({ href: "https://boho.example" });
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener"');
    // Hidden by its own style, not a class the app's Tailwind may not build.
    expect(html).toContain("position:absolute;width:1px;height:1px");
    expect(html).toContain("data-no-md> (opens in a new tab)</span>");
  });

  it("opens a mailto: link where it is, as a plain link", async () => {
    const html = await linkHtml({ href: "mailto:hi@boho.example" });
    expect(html).toBe('<a href="mailto:hi@boho.example">Boho</a>');
  });
});
