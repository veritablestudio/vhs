import { describe, expect, it } from "vite-plus/test";
import { isSpaPath, routeMatches } from "./shell.ts";

describe("routeMatches", () => {
  it("matches a static route exactly", () => {
    expect(routeMatches({ route: "/rehearsal", path: "/rehearsal" })).toBe(
      true,
    );
    expect(routeMatches({ route: "/rehearsal", path: "/rehearsals" })).toBe(
      false,
    );
  });

  it("matches one segment for a param", () => {
    expect(routeMatches({ route: "/room/:id", path: "/room/42" })).toBe(true);
    expect(routeMatches({ route: "/room/:id", path: "/room/42/x" })).toBe(
      false,
    );
    expect(routeMatches({ route: "/room/:id", path: "/room/" })).toBe(false);
  });

  it("matches the rest for a catch-all", () => {
    expect(
      routeMatches({ route: "/:path(.*)", path: "/anything/at/all" }),
    ).toBe(true);
  });

  it("allows an optional param to be missing", () => {
    expect(routeMatches({ route: "/songs/:slug?", path: "/songs/" })).toBe(
      true,
    );
  });

  it("allows a trailing slash", () => {
    expect(routeMatches({ route: "/rehearsal", path: "/rehearsal/" })).toBe(
      true,
    );
  });

  it("is case-sensitive", () => {
    expect(routeMatches({ route: "/rehearsal", path: "/Rehearsal" })).toBe(
      false,
    );
  });

  it("treats regex characters in static segments literally", () => {
    expect(routeMatches({ route: "/a.b", path: "/axb" })).toBe(false);
  });
});

describe("isSpaPath", () => {
  it("is true when any route matches", () => {
    const routes = ["/rehearsal", "/room/:id"];
    expect(isSpaPath({ path: "/room/7", routes })).toBe(true);
    expect(isSpaPath({ path: "/songs", routes })).toBe(false);
  });
});
