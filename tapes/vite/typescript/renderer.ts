// Runs VHS's prerender Worker in workerd while the build runs, through Vite's
// preview, and asks it for the plan and for each page.
import type { PreviewServer } from "vite";
import type * as Vite from "vite";
import type { Renderer, RenderPageInput } from "./build.ts";
import { PLAN_PATH, RENDER_PATH, type Plan } from "./prerender.ts";
import { importFromApp } from "./resolve.ts";
import type { RenderMode } from "../../vue/typescript/render.ts";

// Tells Cloudflare's Vite plugin to run the prerender Worker in front.
const PRERENDER_FLAG = "CLOUDFLARE_VITE_BUILD";

// One POST to the prerender Worker; its error page becomes a thrown error.
type AskInput = {
  origin: string;
  path: string;
  body: unknown;
};
async function ask(input: AskInput): Promise<Response> {
  const response = await fetch(input.origin + input.path, {
    method: "POST",
    body: JSON.stringify(input.body),
  });
  if (!response.ok) {
    throw new Error(
      `The prerender Worker answered ${response.status} for ${input.path}:\n${await response.text()}`,
    );
  }
  return response;
}

// The preview's address, like "http://localhost:4173".
type OriginOfInput = { server: PreviewServer };
function originOf(input: OriginOfInput): string {
  const url = input.server.resolvedUrls?.local[0];
  if (url === undefined) {
    throw new Error("Vite's preview started without an address.");
  }
  return url.replace(/\/$/, "");
}

// The renderer, and close to stop workerd when the pages are written.
type RunningRenderer = Renderer & { close: () => Promise<void> };

type StartRendererInput = { root: string };
async function startRenderer(
  input: StartRendererInput,
): Promise<RunningRenderer> {
  const vite = (await importFromApp({
    root: input.root,
    name: "vite",
    subpath: ".",
  })) as typeof Vite;

  process.env[PRERENDER_FLAG] = "true";
  let server: PreviewServer;
  try {
    server = await vite.preview({
      root: input.root,
      logLevel: "warn",
      preview: { port: 0, open: false }, // any free port
    });
  } finally {
    delete process.env[PRERENDER_FLAG];
  }
  const origin = originOf({ server });

  return {
    plan: async (plan: { render: RenderMode }): Promise<Plan> => {
      const response = await ask({ origin, path: PLAN_PATH, body: plan });
      return (await response.json()) as Plan;
    },
    render: async (page: RenderPageInput): Promise<string> => {
      const response = await ask({ origin, path: RENDER_PATH, body: page });
      return await response.text();
    },
    close: async (): Promise<void> => {
      await server.close();
    },
  };
}

export { startRenderer };
