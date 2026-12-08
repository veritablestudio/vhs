// The site's address with no trailing slash, so "https://a.com/" and
// "https://a.com" both join paths the same way. Throws on anything that
// isn't an http(s) address: a typo here would publish a broken sitemap.
type SiteOriginInput = { siteUrl: string };
function siteOrigin(input: SiteOriginInput): string {
  if (!/^https?:\/\/[^/]+/.test(input.siteUrl)) {
    throw new Error(
      `siteUrl must start with http:// or https://, got: ${input.siteUrl}`,
    );
  }
  if (input.siteUrl.endsWith("/")) {
    return input.siteUrl.slice(0, -1);
  }
  return input.siteUrl;
}

// Makes text safe inside XML: & < > " ' would otherwise break the file.
type EscapeXmlInput = { text: string };
function escapeXml(input: EscapeXmlInput): string {
  return input.text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

// sitemap.xml: every page's full URL, so search engines can find them all.
type SitemapXmlInput = {
  siteUrl: string;
  paths: ReadonlyArray<string>;
};
function sitemapXml(input: SitemapXmlInput): string {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  const lines: Array<string> = [];

  for (const path of input.paths) {
    if (!path.startsWith("/")) {
      throw new Error(`Sitemap paths must start with "/", got: ${path}`);
    }
    const url = escapeXml({ text: origin + path });
    lines.push(`  <url><loc>${url}</loc></url>`);
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...lines,
    "</urlset>",
    "",
  ].join("\n");
}

// robots.txt: lets every crawler in and points them to the sitemap.
type RobotsTxtInput = { siteUrl: string };
function robotsTxt(input: RobotsTxtInput): string {
  const origin = siteOrigin({ siteUrl: input.siteUrl });
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

export { robotsTxt, siteOrigin, sitemapXml };
