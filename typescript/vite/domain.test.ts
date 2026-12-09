import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  findDomains,
  layoutProblems,
  pageFolders,
  routeFiles,
} from "./domain.ts";

let root = "";

// Makes an app folder holding these files, each empty.
type AppWithInput = { files: Array<string> };
async function appWith(input: AppWithInput): Promise<string> {
  root = await mkdtemp(join(tmpdir(), "vhs-domain-"));
  for (const file of input.files) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), "");
  }
  return root;
}

afterEach(async (): Promise<void> => {
  await rm(root, { recursive: true, force: true });
});

describe("findDomains", () => {
  it("finds every domain, nested ones under their parent's URL", async () => {
    const app = await appWith({
      files: [
        "src/domain/song/song.service.ts",
        "src/domain/song/page/index.vue",
        "src/domain/song/setlist/setlist.route.ts",
        "src/domain/room/page/[id].vue",
      ],
    });
    expect(await findDomains({ root: app })).toEqual([
      { name: "room", path: "/room", dir: "src/domain/room" },
      { name: "song", path: "/song", dir: "src/domain/song" },
      {
        name: "setlist",
        path: "/song/setlist",
        dir: "src/domain/song/setlist",
      },
    ]);
  });

  it("finds none without src/domain", async () => {
    const app = await appWith({ files: ["src/app/main.ts"] });
    expect(await findDomains({ root: app })).toEqual([]);
  });
});

describe("pageFolders", () => {
  it("lists app/page at / and each domain's page/ under its URL", async () => {
    const app = await appWith({
      files: [
        "src/app/page/index.vue",
        "src/domain/song/page/index.vue",
        "src/domain/song/song.route.ts",
        "src/domain/room/room.service.ts",
      ],
    });
    const domains = await findDomains({ root: app });
    expect(await pageFolders({ root: app, domains })).toEqual([
      { src: "src/app/page", path: "" },
      { src: "src/domain/song/page", path: "song/" },
    ]);
  });
});

describe("routeFiles", () => {
  it("mounts each domain's route file at its URL", async () => {
    const app = await appWith({
      files: [
        "src/domain/song/song.route.ts",
        "src/domain/song/setlist/setlist.route.ts",
        "src/domain/room/room.service.ts",
      ],
    });
    const domains = await findDomains({ root: app });
    expect(await routeFiles({ root: app, domains })).toEqual([
      { path: "/song", file: "src/domain/song/song.route.ts" },
      {
        path: "/song/setlist",
        file: "src/domain/song/setlist/setlist.route.ts",
      },
    ]);
  });
});

describe("layoutProblems", () => {
  it("passes an app that follows the rules", async () => {
    const app = await appWith({
      files: [
        "src/app/main.ts",
        "src/app/page/index.vue",
        "src/ui/ui.css",
        "src/domain/song/song.service.ts",
        "src/domain/song/song.client.swift",
        "src/domain/song/page/index.vue",
        "src/domain/song/component/SongCard.vue",
      ],
    });
    const domains = await findDomains({ root: app });
    expect(await layoutProblems({ root: app, domains })).toEqual([]);
  });

  it("names a module with an unknown role, and lists the roles", async () => {
    const app = await appWith({
      files: ["src/domain/song/song.helpers.ts", "src/domain/song/api.ts"],
    });
    const domains = await findDomains({ root: app });
    const problems = await layoutProblems({ root: app, domains });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("src/domain/song/api.ts");
    expect(problems[1]).toContain("sql, schema, service, route, client");
  });

  it("keeps src/ to app/, ui/ and domain/", async () => {
    const app = await appWith({
      files: ["src/pages/index.vue", "src/main.ts", "src/domain/songs.ts"],
    });
    const domains = await findDomains({ root: app });
    const problems = await layoutProblems({ root: app, domains });
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain("src/pages/");
    expect(problems[1]).toContain("src/main.ts");
    expect(problems[2]).toContain("src/domain/songs.ts");
  });

  it("keeps code out of page/ and component/", async () => {
    const app = await appWith({
      files: ["src/domain/song/page/load.ts"],
    });
    const domains = await findDomains({ root: app });
    const problems = await layoutProblems({ root: app, domains });
    expect(problems).toEqual([
      "src/domain/song/page/load.ts: page/ holds views, .vue or .swift. Code goes beside it as song.<role>.ts.",
    ]);
  });
});
