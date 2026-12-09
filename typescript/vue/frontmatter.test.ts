import { describe, expect, it } from "vite-plus/test";
import { seoFromFrontmatter } from "./frontmatter.ts";

describe("seoFromFrontmatter", () => {
  it("takes the title, description and image, and nothing else", () => {
    const frontmatter = {
      title: "About",
      description: "How.",
      image: "/og.png",
      order: 1,
    };
    expect(seoFromFrontmatter({ frontmatter })).toEqual({
      title: "About",
      description: "How.",
      image: "/og.png",
    });
  });

  it("skips values that aren't text", () => {
    expect(seoFromFrontmatter({ frontmatter: { title: 3 } })).toEqual({});
  });
});
