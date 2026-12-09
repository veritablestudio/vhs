import { describe, expect, it } from "vite-plus/test";
import { exportTarget, importFromApp, subpathTarget } from "./resolve.ts";

describe("exportTarget", () => {
  it("returns a plain path as-is", () => {
    expect(exportTarget({ entry: "./dist/index.mjs" })).toBe(
      "./dist/index.mjs",
    );
  });

  it("prefers import over require", () => {
    const entry = { require: "./index.cjs", import: "./index.mjs" };
    expect(exportTarget({ entry })).toBe("./index.mjs");
  });

  it("falls back to default", () => {
    const entry = { types: "./index.d.ts", default: "./index.js" };
    expect(exportTarget({ entry })).toBe("./index.js");
  });

  it("follows nested conditions", () => {
    const entry = { import: { types: "./a.d.mts", default: "./a.mjs" } };
    expect(exportTarget({ entry })).toBe("./a.mjs");
  });

  it("returns undefined when only require is offered", () => {
    expect(exportTarget({ entry: { require: "./a.cjs" } })).toBeUndefined();
  });
});

describe("subpathTarget", () => {
  it("finds a subpath in a subpath map", () => {
    const packageJson = { exports: { ".": "./main.js", "./vite": "./v.mjs" } };
    expect(subpathTarget({ packageJson, subpath: "./vite" })).toBe("./v.mjs");
  });

  it("treats a string as the main entry", () => {
    const packageJson = { exports: "./main.js" };
    expect(subpathTarget({ packageJson, subpath: "." })).toBe("./main.js");
    expect(subpathTarget({ packageJson, subpath: "./vite" })).toBeUndefined();
  });

  it("treats a conditions object as the main entry", () => {
    const packageJson = { exports: { import: "./m.mjs", require: "./m.cjs" } };
    expect(subpathTarget({ packageJson, subpath: "." })).toBe("./m.mjs");
  });

  it("returns undefined for a missing subpath", () => {
    const packageJson = { exports: { ".": "./main.js" } };
    expect(subpathTarget({ packageJson, subpath: "./vite" })).toBeUndefined();
  });

  it("returns undefined without exports", () => {
    expect(
      subpathTarget({ packageJson: { main: "x.js" }, subpath: "." }),
    ).toBeUndefined();
  });
});

describe("importFromApp", () => {
  it("imports a subpath from the app's node_modules", async () => {
    const vueRouterVite = await importFromApp({
      root: process.cwd(),
      name: "vue-router",
      subpath: "./vite",
    });
    expect(typeof (vueRouterVite as { default: unknown }).default).toBe(
      "function",
    );
  });

  it("explains how to install a missing package", async () => {
    await expect(
      importFromApp({
        root: process.cwd(),
        name: "not-a-package",
        subpath: ".",
      }),
    ).rejects.toThrow("pnpm add not-a-package");
  });
});
