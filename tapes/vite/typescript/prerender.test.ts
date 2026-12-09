import { describe, expect, it } from "vite-plus/test";
import { pathsToPrerender, spaRoutes } from "./prerender.ts";

describe("pathsToPrerender", () => {
  it("returns nothing for no routes", async () => {
    const paths = await pathsToPrerender({ routes: [], render: "ssg" });
    expect(paths).toEqual([]);
  });

  describe("render mode", () => {
    it("includes a static route when the default is ssg", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/about" }],
        render: "ssg",
      });
      expect(paths).toEqual(["/about"]);
    });

    it("skips a static route when the default is spa", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/about" }],
        render: "spa",
      });
      expect(paths).toEqual([]);
    });

    it("lets a route's own render beat the default", async () => {
      const paths = await pathsToPrerender({
        routes: [
          { path: "/about", meta: { render: "spa" } },
          { path: "/pricing", meta: { render: "ssg" } },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/pricing"]);
    });
  });

  describe("dynamic routes", () => {
    it("treats any param as dynamic, whatever its name", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/threads/:id", meta: { render: "spa" } }],
        render: "ssg",
      });
      expect(paths).toEqual([]);
    });

    it("expands a dynamic route with its paths", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/songs/:slug",
            meta: {
              paths: (): Array<string> => {
                return ["/songs/30-90", "/songs/sunday"];
              },
            },
          },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/songs/30-90", "/songs/sunday"]);
    });

    it("waits for async paths", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/songs/:slug",
            meta: {
              paths: async (): Promise<Array<string>> => {
                return ["/songs/30-90"];
              },
            },
          },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/songs/30-90"]);
    });

    it("throws for a dynamic ssg route with no paths", async () => {
      await expect(
        pathsToPrerender({
          routes: [{ path: "/songs/:slug" }],
          render: "ssg",
        }),
      ).rejects.toThrow("/songs/:slug");
    });

    it("skips a dynamic spa route even with no paths", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/room/:id", meta: { render: "spa" } }],
        render: "ssg",
      });
      expect(paths).toEqual([]);
    });
  });

  describe("children", () => {
    it("joins a parent and child path", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/songs",
            component: "SongsLayout",
            children: [{ path: "boho-days" }],
          },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/songs", "/songs/boho-days"]);
    });

    it("gives an empty child its parent's path, listed once", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/songs", children: [{ path: "" }] }],
        render: "ssg",
      });
      expect(paths).toEqual(["/songs"]);
    });

    it("does not double the slash under the root", async () => {
      const paths = await pathsToPrerender({
        routes: [
          { path: "/", component: "Home", children: [{ path: "about" }] },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/", "/about"]);
    });

    it("keeps a child that starts with a slash as-is", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/songs",
            meta: { render: "spa" },
            children: [{ path: "/about", meta: { render: "ssg" } }],
          },
        ],
        render: "spa",
      });
      expect(paths).toEqual(["/about"]);
    });

    it("skips a group of pages that has no page of its own", async () => {
      const paths = await pathsToPrerender({
        routes: [{ path: "/songs", children: [{ path: "sunday" }] }],
        render: "ssg",
      });
      expect(paths).toEqual(["/songs/sunday"]);
    });

    it("lets a child inherit its parent's render", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/app",
            meta: { render: "spa" },
            children: [{ path: "settings" }],
          },
        ],
        render: "ssg",
      });
      expect(paths).toEqual([]);
    });

    it("lets a child's own render beat its parent's", async () => {
      const paths = await pathsToPrerender({
        routes: [
          {
            path: "/app",
            meta: { render: "spa" },
            children: [{ path: "help", meta: { render: "ssg" } }],
          },
        ],
        render: "ssg",
      });
      expect(paths).toEqual(["/app/help"]);
    });
  });

  it("skips a redirect", async () => {
    const paths = await pathsToPrerender({
      routes: [{ path: "/boho", redirect: "/songs/boho-days" }],
      render: "ssg",
    });
    expect(paths).toEqual([]);
  });

  it("lists a path once even when two routes produce it", async () => {
    const paths = await pathsToPrerender({
      routes: [{ path: "/about" }, { path: "/about" }],
      render: "ssg",
    });
    expect(paths).toEqual(["/about"]);
  });
});

describe("spaRoutes", () => {
  it("lists static and dynamic spa routes", () => {
    const routes = spaRoutes({
      routes: [
        { path: "/" },
        { path: "/rehearsal", meta: { render: "spa" } },
        { path: "/room/:id", meta: { render: "spa" } },
      ],
      render: "ssg",
    });
    expect(routes).toEqual(["/rehearsal", "/room/:id"]);
  });

  it("lists every page when the default is spa", () => {
    const routes = spaRoutes({
      routes: [{ path: "/" }, { path: "/songs/:slug" }],
      render: "spa",
    });
    expect(routes).toEqual(["/", "/songs/:slug"]);
  });

  it("joins children and skips groups and redirects", () => {
    const routes = spaRoutes({
      routes: [
        { path: "/songs", children: [{ path: ":slug" }] },
        { path: "/old", redirect: "/songs" },
      ],
      render: "spa",
    });
    expect(routes).toEqual(["/songs/:slug"]);
  });
});
