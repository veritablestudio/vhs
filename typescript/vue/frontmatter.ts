import type { UseSeoInput } from "./seo.ts";

// A page's frontmatter as SEO tags: its title, description and image.
type SeoFromFrontmatterInput = { frontmatter: Record<string, unknown> };
function seoFromFrontmatter(input: SeoFromFrontmatterInput): UseSeoInput {
  const seo: UseSeoInput = {};
  if (typeof input.frontmatter.title === "string") {
    seo.title = input.frontmatter.title;
  }
  if (typeof input.frontmatter.description === "string") {
    seo.description = input.frontmatter.description;
  }
  if (typeof input.frontmatter.image === "string") {
    seo.image = input.frontmatter.image;
  }
  return seo;
}

export { seoFromFrontmatter };
