// Matching URLs against spa route paths, so the Worker knows when to serve
// the shell (the app with an empty page) instead of a 404. Route paths use
// vue-router's syntax: ":slug" for one segment, ":path(.*)" for the rest.

// One segment of a route path as a regular expression.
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

// Whether a URL path, like "/room/42", matches a route path, like
// "/room/:id". Case-sensitive, like the router.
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
