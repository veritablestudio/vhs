import { describe, expect, it } from "vite-plus/test";
import { injectApp, injectHead, preloadLinks } from "./html.ts";

const TEMPLATE = [
  "<html><head>",
  '<script type="module" src="/assets/app.js"></script>',
  "</head><body>",
  '<div id="app"></div>',
  "</body></html>",
].join("");

describe("injectApp", () => {
  it("puts the app inside the app div", () => {
    const html = injectApp({ template: TEMPLATE, appHtml: "<h1>Boho</h1>" });
    expect(html).toContain('<div id="app"><h1>Boho</h1></div>');
  });

  it("allows whitespace and attributes in the app div", () => {
    const template = '<body><div id="app" class="x">\n  </div></body>';
    const html = injectApp({ template, appHtml: "<p>30/90</p>" });
    expect(html).toBe(
      '<body><div id="app" class="x"><p>30/90</p></div></body>',
    );
  });

  it("keeps dollar signs in the app as-is", () => {
    const html = injectApp({ template: TEMPLATE, appHtml: "<p>$1 $&</p>" });
    expect(html).toContain("<p>$1 $&</p>");
  });

  it("throws when there's no app div", () => {
    expect(() => {
      return injectApp({ template: "<body></body>", appHtml: "x" });
    }).toThrow('<div id="app">');
  });
});

describe("preloadLinks", () => {
  const manifest = {
    "src/pages/songs.vue": ["/assets/songs.js", "/assets/songs.css"],
    "src/app.vue": ["/assets/app.js"],
  };

  it("links a page's scripts and styles", () => {
    const links = preloadLinks({
      modules: ["src/pages/songs.vue"],
      manifest,
      template: TEMPLATE,
    });
    expect(links).toBe(
      '<link rel="modulepreload" crossorigin href="/assets/songs.js">' +
        '<link rel="stylesheet" href="/assets/songs.css">',
    );
  });

  it("skips files the template already links", () => {
    const links = preloadLinks({
      modules: ["src/app.vue"],
      manifest,
      template: TEMPLATE,
    });
    expect(links).toBe("");
  });

  it("ignores modules the manifest doesn't know", () => {
    const links = preloadLinks({
      modules: ["src/unknown.ts"],
      manifest,
      template: TEMPLATE,
    });
    expect(links).toBe("");
  });

  it("lists each file once", () => {
    const links = preloadLinks({
      modules: ["src/pages/songs.vue", "src/pages/songs.vue"],
      manifest,
      template: TEMPLATE,
    });
    expect(links.match(/songs\.js/g)?.length).toBe(1);
  });
});

describe("injectHead", () => {
  it("adds tags before </head>", () => {
    const html = injectHead({ html: TEMPLATE, tags: "<link rel=x>" });
    expect(html).toContain("<link rel=x></head>");
  });

  it("leaves the html alone when there are no tags", () => {
    expect(injectHead({ html: TEMPLATE, tags: "" })).toBe(TEMPLATE);
  });
});
