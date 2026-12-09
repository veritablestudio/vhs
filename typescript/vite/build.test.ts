import { describe, expect, it } from "vite-plus/test";
import { fileForPath } from "./build.ts";

describe("fileForPath", () => {
  it("writes the home page to index.html", () => {
    expect(fileForPath({ path: "/" })).toBe("index.html");
  });

  it("writes a page to a flat file", () => {
    expect(fileForPath({ path: "/songs" })).toBe("songs.html");
  });

  it("writes a nested page into its folder", () => {
    expect(fileForPath({ path: "/songs/sunday" })).toBe("songs/sunday.html");
  });

  it("drops a trailing slash", () => {
    expect(fileForPath({ path: "/songs/" })).toBe("songs.html");
  });

  it("writes the 404 page to 404.html", () => {
    expect(fileForPath({ path: "/404" })).toBe("404.html");
  });
});
