import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type * as TypeScript from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  declarationsCode,
  readSwiftDeclarations,
  shapeDifference,
  swiftClient,
  swiftName,
  swiftType,
  type Translation,
} from "./swift.ts";

const ts = createRequire(import.meta.url)("typescript") as typeof TypeScript;

describe("swiftName", () => {
  it("keeps a plain name", () => {
    expect(swiftName({ name: "title" })).toBe("title");
  });

  it("camel-cases one with dashes or underscores", () => {
    expect(swiftName({ name: "lead-vocal" })).toBe("leadVocal");
    expect(swiftName({ name: "opening_number" })).toBe("openingNumber");
  });

  it("escapes Swift's own words", () => {
    expect(swiftName({ name: "in" })).toBe("`in`");
    expect(swiftName({ name: "default" })).toBe("`default`");
  });
});

describe("swiftType", () => {
  let dir = "";
  let checker: TypeScript.TypeChecker | undefined = undefined;
  let source: TypeScript.SourceFile | undefined = undefined;

  beforeAll(async (): Promise<void> => {
    dir = await mkdtemp(join(tmpdir(), "vhs-swift-"));
    const file = join(dir, "types.ts");
    await writeFile(
      file,
      [
        "type Song = { slug: string; act: number; encore?: boolean };",
        'type Role = "admin" | "member";',
        "export type Shapes = {",
        "  song: Song;",
        "  songs: Array<Song>;",
        "  maybe: Song | null;",
        "  role: Role;",
        '  mood: "high" | "low-key";',
        "  plays: Record<string, number>;",
        "  cast: { name: string };",
        "  when: Date;",
        "  either: string | number;",
        "};",
        "",
      ].join("\n"),
    );
    const program = ts.createProgram([file], { strict: true, noEmit: true });
    checker = program.getTypeChecker();
    source = program.getSourceFile(file);
  });

  afterAll(async (): Promise<void> => {
    await rm(dir, { recursive: true, force: true });
  });

  // One field of Shapes as Swift, with what got declared and what's wrong.
  type TranslateInput = { field: string };
  type Translated = {
    type: string;
    translation: Translation;
  };
  function translate(input: TranslateInput): Translated {
    const check = checker as TypeScript.TypeChecker;
    const module = check.getSymbolAtLocation(source as TypeScript.SourceFile);
    const shapes = check.getExportsOfModule(module as TypeScript.Symbol)[0];
    const type = check.getDeclaredTypeOfSymbol(shapes as TypeScript.Symbol);
    const field = check.getPropertyOfType(type, input.field);
    const translation: Translation = {
      schemaNames: [],
      ts,
      checker: check,
      declarations: new Map(),
      problems: [],
      where: "song.route.ts",
    };
    return {
      type: swiftType({
        translation,
        type: check.getTypeOfSymbol(field as TypeScript.Symbol),
        hint: "SongGet",
      }),
      translation,
    };
  }

  it("declares a named object as a struct of its own name", () => {
    const translated = translate({ field: "song" });
    expect(translated.type).toBe("Song");
    expect(
      declarationsCode({
        declarations: [...translated.translation.declarations.values()],
      }),
    ).toBe(
      [
        "struct Song: Codable, Equatable, Sendable {",
        "  let slug: String",
        "  let act: Double",
        "  let encore: Bool?",
        "}",
      ].join("\n"),
    );
  });

  it("reads arrays, null and records", () => {
    expect(translate({ field: "songs" }).type).toBe("[Song]");
    expect(translate({ field: "maybe" }).type).toBe("Song?");
    expect(translate({ field: "plays" }).type).toBe("[String: Double]");
  });

  it("declares a union of strings as an enum", () => {
    const translated = translate({ field: "role" });
    expect(translated.type).toBe("Role");
    const role = translated.translation.declarations.get("Role");
    expect(role?.shape).toEqual({ kind: "enum", cases: ["admin", "member"] });
  });

  it("gives a case that isn't a Swift name its JSON text", () => {
    const translated = translate({ field: "mood" });
    expect(
      declarationsCode({
        declarations: [...translated.translation.declarations.values()],
      }),
    ).toContain('case lowKey = "low-key"');
  });

  it("names a nameless object from the hint", () => {
    expect(translate({ field: "cast" }).type).toBe("SongGet");
  });

  it("refuses what isn't plain JSON", () => {
    expect(translate({ field: "when" }).translation.problems[0]).toContain(
      "Date isn't plain JSON",
    );
    expect(translate({ field: "either" }).translation.problems[0]).toContain(
      "mixes kinds of values",
    );
  });
});

describe("swiftClient", () => {
  it("writes one function per route, nested by path part", () => {
    const text = swiftClient({
      header: "// Code generated by VHS from song.route.ts. DO NOT EDIT.",
      domain: "song",
      declarations: [],
      calls: [
        {
          keys: [],
          verb: "read",
          method: "GET",
          route: "/api/song/:slug",
          path: "/api/song/\\(API.segment(slug))",
          parameters: [{ key: "slug", name: "slug", type: "String" }],
          query: [],
          body: undefined,
          value: "Song",
        },
        {
          keys: ["lyrics"],
          verb: "list",
          method: "GET",
          route: "/api/song/lyrics",
          path: "/api/song/lyrics",
          parameters: [{ key: "act", name: "act", type: "String?" }],
          query: [{ key: "act", name: "act", type: "String?" }],
          body: undefined,
          value: "[String]",
        },
      ],
    });
    expect(text).toContain("struct SongClient: Sendable {");
    expect(text).toContain("  let lyrics = SongLyricsClient()");
    expect(text).toContain(
      "  func read(slug: String) async -> Result<Song, AppError> {",
    );
    expect(text).toContain(
      "    func list(act: String? = nil) async -> Result<[String], AppError> {",
    );
    expect(text).toContain(
      '        query: [URLQueryItem(name: "act", value: act)].filter { $0.value != nil }',
    );
    expect(text).toContain("let song = SongClient()");
  });

  it("writes the domain's types above its calls, or alone when it has no routes", () => {
    const declarations = [
      {
        name: "Song",
        file: "src/domain/song/song.schema.ts",
        shape: {
          kind: "struct" as const,
          fields: [{ key: "slug", name: "slug", type: "String" }],
        },
      },
    ];
    const typesOnly = swiftClient({
      header:
        "// Code generated by VHS from the song domain's types. DO NOT EDIT.",
      domain: "song",
      declarations,
      calls: [],
    });
    expect(typesOnly).toContain("struct Song: Codable");
    expect(typesOnly).not.toContain("SongClient");
  });
});

describe("readSwiftDeclarations and shapeDifference", () => {
  const written = readSwiftDeclarations({
    text: [
      "// Who is asking.",
      "struct Context: Codable {",
      "  let user: User?",
      "  var isNew: Bool { user == nil }",
      "  static let guest = Context(user: nil)",
      "}",
      "enum UserRole: String, Codable {",
      '  case admin, member = "member"',
      "}",
    ].join("\n"),
  });

  it("reads a struct's stored fields and an enum's cases", () => {
    expect(written.get("Context")).toEqual({
      kind: "struct",
      fields: [{ key: "user", name: "user", type: "User?" }], // not isNew: it's computed
    });
    expect(written.get("UserRole")).toEqual({
      kind: "enum",
      cases: ["admin", "member"],
    });
  });

  it("says what differs, or nothing when it matches", () => {
    expect(
      shapeDifference({
        expected: { kind: "enum", cases: ["member", "admin"] },
        written: written.get("UserRole"),
      }),
    ).toBeUndefined();
    expect(
      shapeDifference({
        expected: { kind: "enum", cases: ["admin"] },
        written: written.get("UserRole"),
      }),
    ).toBe("its cases are admin, member, not admin");
    expect(
      shapeDifference({
        expected: { kind: "struct", fields: [] },
        written: undefined,
      }),
    ).toBe("it's missing");
  });
});
