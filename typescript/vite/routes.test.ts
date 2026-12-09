import { describe, expect, it } from "vite-plus/test";
import { changesRoutes, routesModuleCode } from "./routes.ts";

describe("routesModuleCode", () => {
  it("imports each route file and lists it with its path", () => {
    const code = routesModuleCode({
      root: "/app",
      files: [
        { path: "/song", file: "src/domain/song/song.route.ts" },
        { path: "/room", file: "src/domain/room/room.route.ts" },
      ],
    });
    expect(code).toBe(
      [
        'import route0 from "/app/src/domain/song/song.route.ts";',
        'import route1 from "/app/src/domain/room/room.route.ts";',
        "",
        "export const routes = [",
        '  { path: "/song", route: route0 },',
        '  { path: "/room", route: route1 },',
        "];",
        "",
      ].join("\n"),
    );
  });

  it("lists no routes when there are none", () => {
    expect(routesModuleCode({ root: "/app", files: [] })).toContain(
      "export const routes = [\n];",
    );
  });
});

describe("changesRoutes", () => {
  it("is true for a folder added or removed in src/domain", () => {
    expect(
      changesRoutes({
        root: "/app",
        path: "/app/src/domain/rehearsal",
        isFolder: true,
      }),
    ).toBe(true);
  });

  it("is true for a route file", () => {
    expect(
      changesRoutes({
        root: "/app",
        path: "/app/src/domain/song/song.route.ts",
        isFolder: false,
      }),
    ).toBe(true);
  });

  it("is false for any other file, and outside src/domain", () => {
    expect(
      changesRoutes({
        root: "/app",
        path: "/app/src/domain/song/page/index.vue",
        isFolder: false,
      }),
    ).toBe(false);
    expect(
      changesRoutes({ root: "/app", path: "/app/src/ui", isFolder: true }),
    ).toBe(false);
  });
});
