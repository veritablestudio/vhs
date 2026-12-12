import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { markdownPlugin, pageModule, routeMetaOf } from "./markdown.ts";

// A .md file in a fresh folder, for the plugin to read.
type MarkdownFileInput = { text: string };
async function markdownFile(input: MarkdownFileInput): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "vhs-md-"));
  const file = join(dir, "about.md");
  await writeFile(file, input.text);
  return file;
}

// What the plugin turns a .md file into, or null for anything else.
type LoadInput = { id: string };
async function load(input: LoadInput): Promise<string | null> {
  const plugin = markdownPlugin({});
  const hook = plugin.load as (id: string) => Promise<string | null>;
  return await hook(input.id);
}

describe("markdownPlugin", () => {
  it("turns a .md page into a module that renders its parsed document", async () => {
    const id = await markdownFile({
      text: "---\ntitle: About\n---\n\n# About\n\n```ts\nconst a = 1;\n```\n",
    });
    const code = await load({ id });
    expect(code).toContain(
      'import { MarkdownPage } from "@veritable/vhs/vue";',
    );
    expect(code).toContain('"frontmatter":{"title":"About"}');
    expect(code).toContain('["h1",{"id":"about"},"About"]');
    expect(code).toContain("shiki"); // code highlighted at build
  });

  it("links each section heading to itself, but not the page title", async () => {
    const id = await markdownFile({ text: "# About\n\n## The band\n" });
    const code = await load({ id });
    expect(code).toContain('["h1",{"id":"about"},"About"]');
    expect(code).toMatch(
      /\["h2",\{"id":"the-band"\},\["a",\{[^}]*"href":"#the-band"/,
    );
  });

  it("takes the page's title from its # heading", async () => {
    const id = await markdownFile({ text: "# About\n\nThe band.\n" });
    const code = await load({ id });
    expect(code).toContain('"frontmatter":{"title":"About"}');
  });

  it("leaves every other file alone", async () => {
    expect(await load({ id: "/app/src/app/page/index.vue" })).toBeNull();
  });
});

describe("pageModule", () => {
  it("renders the page's document, with nothing around it", () => {
    const code = pageModule({ document: { nodes: [] } });
    expect(code).toContain("return () => h(MarkdownPage, { document });");
  });
});

describe("routeMetaOf", () => {
  it("reads a .md page's frontmatter, title and ## headings", async () => {
    const file = await markdownFile({
      text: "---\norder: 2\n---\n\n# About the band\n\n## The band\n\n### Drums\n\n## The songs\n",
    });
    expect(await routeMetaOf({ file })).toEqual({
      order: 2,
      title: "About the band",
      headings: [
        { id: "the-band", text: "The band" },
        { id: "the-songs", text: "The songs" },
      ],
    });
  });

  it("keeps the frontmatter's own title, for a shorter sidebar label", async () => {
    const file = await markdownFile({
      text: "---\ntitle: About\n---\n\n# About the band\n",
    });
    expect(await routeMetaOf({ file })).toEqual({
      title: "About",
      headings: [],
    });
  });

  it("has no title for a page with no frontmatter and no # heading", async () => {
    const file = await markdownFile({ text: "The band.\n" });
    expect(await routeMetaOf({ file })).toEqual({ headings: [] });
  });
});
