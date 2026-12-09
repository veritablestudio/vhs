import { describe, expect, it } from "vite-plus/test";
import { llmsTxt, markdownFile, markdownFromHtml } from "./llms.ts";

const ORIGIN = "https://superbia.example";

// A built page: a head from useSeo, a nav, and the content in <main>.
type PageInput = { main: string };
function page(input: PageInput): string {
  return [
    "<!doctype html><html><head>",
    "<title>Sunday · Superbia</title>",
    '<meta name="description" content="The diner &amp; the band.">',
    '<meta property="og:site_name" content="Superbia">',
    '<meta property="og:title" content="Sunday">',
    '</head><body><div id="app"><nav><a href="/">Home</a></nav>',
    input.main,
    "<footer>Superbia</footer></div></body></html>",
  ].join("");
}

describe("markdownFromHtml", () => {
  it("keeps <main> as Markdown, under the page's title and description", () => {
    const html = page({
      main: '<main><h1>Sunday</h1><p>The <strong>diner</strong>. <a href="/song">Every song</a></p></main>',
    });
    expect(markdownFromHtml({ html, origin: ORIGIN })).toEqual({
      title: "Sunday",
      description: "The diner & the band.",
      siteName: "Superbia",
      markdown: [
        "---",
        'title: "Sunday"',
        'description: "The diner & the band."',
        "---",
        "",
        "# Sunday",
        "",
        "The **diner**. [Every song](https://superbia.example/song)",
        "",
      ].join("\n"),
    });
  });

  it("leaves out the page's controls, what's hidden and data-no-md", () => {
    const html = page({
      main: [
        "<main><h1>Songs</h1>",
        "<button>Reload the songs</button>",
        '<form><input name="q"></form>',
        '<div aria-hidden="true">decoration</div>',
        "<div data-no-md><p>only on the page</p></div>",
        "<p>Pick an opener.</p></main>",
      ].join(""),
    });
    const markdown = markdownFromHtml({ html, origin: ORIGIN })?.markdown;
    expect(markdown).toContain("Pick an opener.");
    expect(markdown).not.toContain("Reload");
    expect(markdown).not.toContain("decoration");
    expect(markdown).not.toContain("only on the page");
    expect(markdown).not.toContain("Home"); // the nav, outside <main>
  });

  it("gives nothing for a page without <main>", () => {
    const html = page({ main: "<div><h1>Sunday</h1></div>" });
    expect(markdownFromHtml({ html, origin: ORIGIN })).toBeUndefined();
  });

  it("falls back to <title> when the page set no og:title", () => {
    const html =
      "<html><head><title>Rent</title></head><body><main><p>x</p></main></body></html>";
    expect(markdownFromHtml({ html, origin: ORIGIN })?.title).toBe("Rent");
  });
});

describe("markdownFile", () => {
  it.each([
    { path: "/", file: "index.md" },
    { path: "/song", file: "song.md" },
    { path: "/song/", file: "song.md" },
    { path: "/song/sunday", file: "song/sunday.md" },
  ])("puts $path at $file", (input: { path: string; file: string }) => {
    expect(markdownFile({ path: input.path })).toBe(input.file);
  });
});

describe("llmsTxt", () => {
  it("names the site, sums it up, and links every page's Markdown", () => {
    const home = {
      path: "/",
      title: "Home",
      description: "A musical about turning thirty.",
      siteName: "Superbia",
    };
    const sunday = {
      path: "/song/sunday",
      title: "Sunday",
      description: "",
      siteName: "Superbia",
    };
    expect(llmsTxt({ origin: ORIGIN, home, pages: [home, sunday] })).toBe(
      [
        "# Superbia",
        "",
        "> A musical about turning thirty.",
        "",
        "## Pages",
        "",
        "- [Home](https://superbia.example/index.md): A musical about turning thirty.",
        "- [Sunday](https://superbia.example/song/sunday.md)",
        "",
      ].join("\n"),
    );
  });

  it("names the site by its address when there's no home page", () => {
    const text = llmsTxt({ origin: ORIGIN, home: undefined, pages: [] });
    expect(text.startsWith("# superbia.example\n")).toBe(true);
  });
});
