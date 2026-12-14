import { defineConfig } from "vite-plus";

// Oxfmt formats (80 wide, vertical objects stay vertical); Oxlint lints.
// Tests use the local Postgres (examples/superbia/compose.yaml): VHS's own
// copy its template from "vhs"; each example runs its tests in its folder.
// The compiler drops /// references, so @veritable/vhs/hono gets its
// virtual:vhs/routes types back here, and hono/realtime its workerd types.
type RoutesTypesReferenceInput = { fileName: string };
function routesTypesReference(
  input: RoutesTypesReferenceInput,
): { dts: string } | undefined {
  if (input.fileName === "hono/index.d.ts") {
    return { dts: '/// <reference path="./virtual.d.ts" />' };
  }
  if (input.fileName === "hono/realtime.d.ts") {
    return { dts: '/// <reference path="./cloudflare.d.ts" />' };
  }
  return undefined;
}

// VHS's own tests run with no app, so virtual:vhs/web answers as an app
// with an API at superbia.example.
const TEST_WEB_MODULE = "\0virtual:vhs/web";
function testWebModule(): {
  name: string;
  resolveId: (id: string) => string | undefined;
  load: (id: string) => string | undefined;
} {
  return {
    name: "vhs-test-web-module",
    resolveId: (id: string): string | undefined => {
      if (id === "virtual:vhs/web") {
        return TEST_WEB_MODULE;
      }
      return undefined;
    },
    load: (id: string): string | undefined => {
      if (id === TEST_WEB_MODULE) {
        return 'export const hasApi = true; export const siteOrigin = "https://superbia.example"; export const vhsVersion = "0.0.0";';
      }
      return undefined;
    },
  };
}

export default defineConfig({
  plugins: [testWebModule()],
  // vp pack: what npm ships. Each source file becomes one .js and .d.ts in
  // dist/, since Node won't run TypeScript inside node_modules.
  pack: {
    entry: [
      "typescript/**/*.ts",
      "!typescript/**/*.test.ts",
      "!typescript/**/*.test-d.ts",
      "!typescript/**/*.d.ts",
    ],
    unbundle: true,
    fixedExtension: false,
    dts: true,
    deps: { neverBundle: [/^virtual:/, /^cloudflare:/] }, // the app's build fills these
    copy: [
      { from: "typescript/hono/virtual.d.ts", to: "dist/hono" }, // virtual:vhs/routes
      { from: "typescript/hono/cloudflare.d.ts", to: "dist/hono" }, // workerd's types
      { from: "typescript/vue/virtual.d.ts", to: "dist/vue" }, // for Welcome.vue
      { from: "typescript/vue/Welcome.vue", to: "dist/vue" },
      { from: "typescript/vite/ui.css", to: "dist/vite" },
    ],
    banner: routesTypesReference,
  },
  test: {
    exclude: ["**/node_modules/**", "examples/**", "docs/**"],
    globalSetup: ["./typescript/vite/database.setup.ts"],
    env: {
      VHS_DATABASE_URL: "postgres://postgres:postgres@localhost:5432/vhs",
    },
  },
  fmt: {
    ignorePatterns: ["**/*.client.ts", "**/route.d.ts"], // generated, rewritten on save
    printWidth: 80,
    objectWrap: "preserve",
  },
  lint: {
    env: { browser: true, builtin: true, es2024: true },
    rules: {
      "no-ternary": "error",
      "arrow-body-style": ["error", "always"], // () => { return x }, never () => x
      curly: "error",
      "typescript/consistent-type-definitions": [
        "error",
        "type", // always type, never interface
      ],
      "typescript/array-type": [
        "error",
        { default: "generic" }, // Array<string>, like Record<>
      ],
      "typescript/consistent-indexed-object-style": [
        "error",
        "record", // maps as Record<string, X>
      ],
      "typescript/method-signature-style": [
        "error",
        "property", // name: (details) => void
      ],
      "typescript/prefer-function-type": "error",
      "typescript/consistent-type-imports": "error", // import type
      "typescript/no-explicit-any": "error", // unknown, never any
      "typescript/no-inferrable-types": "error",
      "typescript/explicit-function-return-type": "error", // says its output
    },
    overrides: [
      {
        files: ["**/*.client.ts"], // browser code: schemas and utils only
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/*.service*", "**/*.sql*", "**/*.middleware*"],
                  message: "Browser code imports only .schema and .util files.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
});
