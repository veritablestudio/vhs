// Matches URLs to spa routes, so the Worker knows when to serve the shell.

// One segment of a route path (":slug", ":path(.*)", "songs") as a regex.
type SegmentPatternInput = { segment: string };
function segmentPattern(input: SegmentPatternInput): string {
  if (input.segment.startsWith(":") && input.segment.includes("(.*)")) {
    return ".*";
  }
  if (input.segment === "*") {
    return ".*";
  }
  if (input.segment.startsWith(":") && input.segment.endsWith("?")) {
    return "[^/]*";
  }
  if (input.segment.startsWith(":")) {
    return "[^/]+";
  }
  return input.segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whether a URL path like "/room/42" matches a route like "/room/:id".
type RouteMatchesInput = {
  route: string;
  path: string;
};
function routeMatches(input: RouteMatchesInput): boolean {
  const segments = input.route.split("/").map((segment: string): string => {
    return segmentPattern({ segment });
  });
  const pattern = new RegExp(`^${segments.join("/")}/?$`);
  return pattern.test(input.path);
}

// Whether a URL path belongs to any spa route.
type IsSpaPathInput = {
  path: string;
  routes: ReadonlyArray<string>;
};
function isSpaPath(input: IsSpaPathInput): boolean {
  return input.routes.some((route: string): boolean => {
    return routeMatches({ route, path: input.path });
  });
}

export { isSpaPath, routeMatches };
