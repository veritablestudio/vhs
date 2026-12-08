import { describe, expect, it } from "vite-plus/test";
import { robotsTxt, siteOrigin, sitemapXml } from "./sitemap.ts";

describe("siteOrigin", () => {
  it("drops a trailing slash", () => {
    expect(siteOrigin({ siteUrl: "https://superbia.example/" })).toBe(
      "https://superbia.example",
    );
  });

  it("keeps an address with no trailing slash", () => {
    expect(siteOrigin({ siteUrl: "https://superbia.example" })).toBe(
      "https://superbia.example",
    );
  });

  it("throws when the address has no http(s) scheme", () => {
    expect(() => {
      return siteOrigin({ siteUrl: "superbia.example" });
    }).toThrow("superbia.example");
  });
});

describe("sitemapXml", () => {
  it("lists every path as a full URL", () => {
    const xml = sitemapXml({
      siteUrl: "https://superbia.example",
      paths: ["/", "/about"],
    });
    expect(xml).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "  <url><loc>https://superbia.example/</loc></url>",
        "  <url><loc>https://superbia.example/about</loc></url>",
        "</urlset>",
        "",
      ].join("\n"),
    );
  });

  it("does not double the slash when the site URL ends with one", () => {
    const xml = sitemapXml({
      siteUrl: "https://superbia.example/",
      paths: ["/about"],
    });
    expect(xml).toContain("<loc>https://superbia.example/about</loc>");
  });

  it("escapes characters that would break the XML", () => {
    const xml = sitemapXml({
      siteUrl: "https://superbia.example",
      paths: ["/search?a=1&b=2"],
    });
    expect(xml).toContain(
      "<loc>https://superbia.example/search?a=1&amp;b=2</loc>",
    );
  });

  it("writes an empty urlset for no paths", () => {
    const xml = sitemapXml({ siteUrl: "https://superbia.example", paths: [] });
    expect(xml).toContain("<urlset");
    expect(xml).not.toContain("<url>");
  });

  it("throws on a path without a leading slash", () => {
    expect(() => {
      return sitemapXml({
        siteUrl: "https://superbia.example",
        paths: ["about"],
      });
    }).toThrow("about");
  });
});

describe("robotsTxt", () => {
  it("allows every crawler and points to the sitemap", () => {
    expect(robotsTxt({ siteUrl: "https://superbia.example/" })).toBe(
      [
        "User-agent: *",
        "Allow: /",
        "",
        "Sitemap: https://superbia.example/sitemap.xml",
        "",
      ].join("\n"),
    );
  });
});
