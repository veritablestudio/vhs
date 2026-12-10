import type * as TypeScript from "typescript";

type Ts = typeof TypeScript;

// Names Swift keeps for itself; a field with one is written `in`.
const SWIFT_KEYWORDS = [
  "as",
  "associatedtype",
  "break",
  "case",
  "catch",
  "class",
  "continue",
  "default",
  "defer",
  "deinit",
  "do",
  "else",
  "enum",
  "extension",
  "fallthrough",
  "false",
  "for",
  "func",
  "guard",
  "if",
  "import",
  "in",
  "init",
  "inout",
  "internal",
  "is",
  "let",
  "nil",
  "operator",
  "private",
  "protocol",
  "public",
  "repeat",
  "return",
  "self",
  "Self",
  "static",
  "struct",
  "subscript",
  "super",
  "switch",
  "throw",
  "throws",
  "true",
  "try",
  "typealias",
  "var",
  "where",
  "while",
];

// Objects that aren't plain JSON: a route can't send one as it is.
const NOT_JSON = [
  "Date",
  "Map",
  "Set",
  "Promise",
  "RegExp",
  "URL",
  "Blob",
  "ArrayBuffer",
  "Uint8Array",
];

// One field of a struct: let user: User?
type SwiftField = {
  key: string; // its name in the JSON, like "user"
  name: string; // its name in Swift, like "user"
  type: string; // like "User?"
};

// A Swift type VHS declares: a struct for an object, an enum for a union of
// strings.
type SwiftShape =
  | { kind: "struct"; fields: Array<SwiftField> }
  | { kind: "enum"; cases: Array<string> };
type SwiftDeclaration = {
  name: string; // "Song"
  shape: SwiftShape;
  file: string | undefined; // the TypeScript file that declares it, if any
};

// What a translation collects as it goes: every type it declared, and
// everything it couldn't translate.
type Translation = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>; // the app's schema types, found by shape
  declarations: Map<string, SwiftDeclaration>;
  problems: Array<string>;
  where: string; // where the type came from, for messages
};

// A name as a Swift identifier: "lead-vocal" is leadVocal, "in" is `in`.
type SwiftNameInput = { name: string };
function swiftName(input: SwiftNameInput): string {
  const words = input.name.split(/[^A-Za-z0-9]+/).filter((word): boolean => {
    return word.length > 0;
  });
  let name = words
    .map((word: string, index: number): string => {
      if (index === 0) {
        return word.charAt(0).toLowerCase() + word.slice(1);
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join("");
  if (name.length === 0 || /^[0-9]/.test(name)) {
    name = `value${name}`;
  }
  if (SWIFT_KEYWORDS.includes(name)) {
    return `\`${name}\``;
  }
  return name;
}

// A Swift type name from words: ["song", "list"] is SongList.
type TypeNameInput = { words: Array<string> };
function typeName(input: TypeNameInput): string {
  return input.words
    .flatMap((word: string): Array<string> => {
      return word.split(/[^A-Za-z0-9]+/);
    })
    .map((word: string): string => {
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join("");
}

// A type an app's .schema.ts exports by name, like type Song = z.infer<...>.
type SchemaName = {
  name: string;
  file: string;
  type: TypeScript.Type;
};

// Every type each .schema.ts exports, for one generator run. A library's
// type (Zod's z.infer, Hono's JSON) hides the name; these find it by shape.
type SchemaNamesOfInput = {
  ts: typeof TypeScript;
  checker: TypeScript.TypeChecker;
  files: Array<TypeScript.SourceFile>;
};
function schemaNamesOf(input: SchemaNamesOfInput): Array<SchemaName> {
  const names: Array<SchemaName> = [];
  for (const file of input.files) {
    const module = input.checker.getSymbolAtLocation(file);
    if (module === undefined) {
      continue;
    }
    for (const exported of input.checker.getExportsOfModule(module)) {
      let symbol = exported;
      if ((symbol.flags & input.ts.SymbolFlags.Alias) !== 0) {
        symbol = input.checker.getAliasedSymbol(symbol); // export { Song }
      }
      if ((symbol.flags & input.ts.SymbolFlags.TypeAlias) === 0) {
        continue;
      }
      names.push({
        name: exported.name,
        file: file.fileName,
        type: input.checker.getDeclaredTypeOfSymbol(symbol),
      });
    }
  }
  return names;
}

// The schema type with exactly this shape: each fits the other.
type SchemaNameForInput = {
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>;
  type: TypeScript.Type;
};
function schemaNameFor(input: SchemaNameForInput): SchemaName | undefined {
  const checker = input.checker;
  if (checker.isArrayType(input.type)) {
    return undefined;
  }
  if (checker.getPropertiesOfType(input.type).length === 0) {
    return undefined; // only objects with fields are worth a name
  }
  return input.schemaNames.find((known: SchemaName): boolean => {
    if (known.type === input.type) {
      return true;
    }
    return (
      checker.isTypeAssignableTo(known.type, input.type) &&
      checker.isTypeAssignableTo(input.type, known.type)
    );
  });
}

// A type's own name in TypeScript, if it has one VHS can reuse: type Song = ...
type OwnNameInput = {
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>;
  type: TypeScript.Type;
};
function ownName(input: OwnNameInput): string | undefined {
  const known = schemaNameFor(input);
  if (known !== undefined) {
    return known.name;
  }
  const alias = input.type.aliasSymbol;
  if (alias !== undefined && input.type.aliasTypeArguments === undefined) {
    return alias.name;
  }
  const symbol = input.type.getSymbol();
  if (symbol !== undefined && !symbol.name.startsWith("__")) {
    return symbol.name;
  }
  return undefined;
}

// The file a type is declared in, if it's declared at all.
type DeclaredInInput = {
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>;
  type: TypeScript.Type;
};
function declaredIn(input: DeclaredInInput): string | undefined {
  const known = schemaNameFor(input);
  if (known !== undefined) {
    return known.file;
  }
  let symbol = input.type.aliasSymbol;
  if (symbol === undefined) {
    symbol = input.type.getSymbol();
  }
  const declaration = symbol?.declarations?.[0];
  if (declaration === undefined) {
    return undefined;
  }
  return declaration.getSourceFile().fileName;
}

// Adds a declaration, or says when two different types want one name.
type DeclareInput = {
  translation: Translation;
  declaration: SwiftDeclaration;
};
function declare(input: DeclareInput): void {
  const name = input.declaration.name;
  const existing = input.translation.declarations.get(name);
  if (existing === undefined) {
    input.translation.declarations.set(name, input.declaration);
    return;
  }
  const same =
    JSON.stringify(existing.shape) === JSON.stringify(input.declaration.shape);
  if (!same) {
    input.translation.problems.push(
      `${input.translation.where}: two different types are both called ${name}. Rename one.`,
    );
  }
}

// A TypeScript type as Swift: string is String, number is Double, Song is a
// struct, "admin" | "member" is an enum, and | null is optional. The hint
// names a type that has no name of its own.
type SwiftTypeInput = {
  translation: Translation;
  type: TypeScript.Type;
  hint: string;
};
function swiftType(input: SwiftTypeInput): string {
  const ts = input.translation.ts;
  const checker = input.translation.checker;
  const type = input.type;
  const flags = type.flags;
  const where = input.translation.where;

  if (type.isUnion()) {
    const nothing =
      ts.TypeFlags.Null | ts.TypeFlags.Undefined | ts.TypeFlags.Void;
    const parts = type.types.filter((part): boolean => {
      return (part.flags & nothing) === 0;
    });
    let suffix = "";
    if (parts.length < type.types.length) {
      suffix = "?";
    }
    const all = (flag: number): boolean => {
      return parts.every((part): boolean => {
        return (part.flags & flag) !== 0;
      });
    };
    if (parts.length === 1) {
      return `${swiftType({ ...input, type: parts[0] as TypeScript.Type })}${suffix}`;
    }
    if (all(ts.TypeFlags.BooleanLiteral)) {
      return `Bool${suffix}`;
    }
    if (all(ts.TypeFlags.NumberLiteral)) {
      return `Double${suffix}`;
    }
    if (all(ts.TypeFlags.StringLiteral)) {
      let name = input.hint;
      if (
        type.aliasSymbol !== undefined &&
        type.aliasTypeArguments === undefined
      ) {
        name = type.aliasSymbol.name;
      }
      const cases = parts.map((part): string => {
        return (part as TypeScript.StringLiteralType).value;
      });
      declare({
        translation: input.translation,
        declaration: {
          name,
          shape: { kind: "enum", cases },
          file: declaredIn({
            checker: input.translation.checker,
            schemaNames: input.translation.schemaNames,
            type,
          }),
        },
      });
      return `${name}${suffix}`;
    }
    input.translation.problems.push(
      `${where}: ${checker.typeToString(type)} mixes kinds of values, which Swift can't hold in one field. Use one object type with optional fields.`,
    );
    return `Never${suffix}`;
  }

  if (
    (flags &
      (ts.TypeFlags.String |
        ts.TypeFlags.StringLiteral |
        ts.TypeFlags.TemplateLiteral)) !==
    0
  ) {
    return "String";
  }
  if ((flags & (ts.TypeFlags.Number | ts.TypeFlags.NumberLiteral)) !== 0) {
    return "Double";
  }
  if ((flags & (ts.TypeFlags.Boolean | ts.TypeFlags.BooleanLiteral)) !== 0) {
    return "Bool";
  }
  if ((flags & ts.TypeFlags.Object) === 0) {
    input.translation.problems.push(
      `${where}: ${checker.typeToString(type)} isn't plain JSON, so iOS can't read it. Send strings, numbers, booleans, arrays or plain objects.`,
    );
    return "Never";
  }

  if (checker.isArrayType(type)) {
    const item = checker.getTypeArguments(type as TypeScript.TypeReference)[0];
    return `[${swiftType({ ...input, type: item as TypeScript.Type })}]`;
  }
  const symbol = type.getSymbol();
  const notJson =
    checker.isTupleType(type) ||
    type.getCallSignatures().length > 0 ||
    (symbol !== undefined && NOT_JSON.includes(symbol.name));
  if (notJson) {
    input.translation.problems.push(
      `${where}: ${checker.typeToString(type)} isn't plain JSON, so iOS can't read it. Send a string (like an ISO date) or a plain object.`,
    );
    return "Never";
  }

  const properties = checker.getPropertiesOfType(type);
  const index = checker.getIndexInfosOfType(type)[0];
  if (properties.length === 0 && index !== undefined) {
    return `[String: ${swiftType({ ...input, type: index.type })}]`;
  }

  let name = ownName({
    checker: input.translation.checker,
    schemaNames: input.translation.schemaNames,
    type,
  });
  if (name === undefined) {
    name = input.hint;
  }
  const file = declaredIn({
    checker: input.translation.checker,
    schemaNames: input.translation.schemaNames,
    type,
  });
  const existing = input.translation.declarations.get(name);
  if (existing !== undefined) {
    const elsewhere =
      existing.file !== undefined &&
      file !== undefined &&
      existing.file !== file;
    if (elsewhere) {
      input.translation.problems.push(
        `${where}: two different types are both called ${name}. Rename one.`,
      );
    }
    return name; // declared already, or being declared: a type that holds itself
  }
  const placeholder: SwiftDeclaration = {
    name,
    shape: { kind: "struct", fields: [] },
    file,
  };
  input.translation.declarations.set(name, placeholder);
  const fields = properties.map((property): SwiftField => {
    let fieldType = swiftType({
      ...input,
      type: checker.getTypeOfSymbol(property),
      hint: typeName({ words: [name, property.name] }),
    });
    const optional = (property.flags & ts.SymbolFlags.Optional) !== 0;
    if (optional && !fieldType.endsWith("?")) {
      fieldType = `${fieldType}?`;
    }
    return {
      key: property.name,
      name: swiftName({ name: property.name }),
      type: fieldType,
    };
  });
  placeholder.shape = { kind: "struct", fields };
  return name;
}

// A declaration as Swift code.
type DeclarationCodeInput = { declaration: SwiftDeclaration };
function declarationCode(input: DeclarationCodeInput): string {
  const declaration = input.declaration;
  const shape = declaration.shape;
  if (shape.kind === "enum") {
    const cases = shape.cases.map((value: string): string => {
      const name = swiftName({ name: value });
      if (name === value) {
        return `  case ${name}`;
      }
      return `  case ${name} = ${JSON.stringify(value)}`;
    });
    return [
      `enum ${declaration.name}: String, Codable, Equatable, Sendable {`,
      ...cases,
      "}",
    ].join("\n");
  }
  const lines = [`struct ${declaration.name}: Codable, Equatable, Sendable {`];
  for (const field of shape.fields) {
    lines.push(`  let ${field.name}: ${field.type}`);
  }
  const renamed = shape.fields.some((field: SwiftField): boolean => {
    return field.name.replace(/`/g, "") !== field.key;
  });
  if (renamed) {
    lines.push("");
    lines.push("  enum CodingKeys: String, CodingKey {");
    for (const field of shape.fields) {
      if (field.name.replace(/`/g, "") === field.key) {
        lines.push(`    case ${field.name}`);
      } else {
        lines.push(`    case ${field.name} = ${JSON.stringify(field.key)}`);
      }
    }
    lines.push("  }");
  }
  lines.push("}");
  return lines.join("\n");
}

// One Swift file's declarations, in name order so the file never churns.
type DeclarationsCodeInput = { declarations: Array<SwiftDeclaration> };
function declarationsCode(input: DeclarationsCodeInput): string {
  return [...input.declarations]
    .sort((a, b): number => {
      return a.name.localeCompare(b.name);
    })
    .map((declaration): string => {
      return declarationCode({ declaration });
    })
    .join("\n\n");
}

// The structs and enums written by hand in a Swift file, as shapes, so VHS
// can check them against TypeScript. It reads only simple declarations:
// struct X { let a: T } and enum X: String { case a, b = "c" }.
type ReadSwiftDeclarationsInput = { text: string };
function readSwiftDeclarations(
  input: ReadSwiftDeclarationsInput,
): Map<string, SwiftShape> {
  const found = new Map<string, SwiftShape>();
  const text = input.text.replace(/\/\/.*$/gm, ""); // without comments
  const start = /\b(struct|enum)\s+(\w+)[^{]*\{/g;
  for (let match = start.exec(text); match !== null; match = start.exec(text)) {
    let depth = 1;
    let index = start.lastIndex;
    let body = "";
    while (index < text.length && depth > 0) {
      const char = text.charAt(index);
      if (char === "{") {
        depth += 1;
        if (depth === 2) {
          body += "{}"; // marks a nested body, like a computed property's
        }
      }
      if (char === "}") {
        depth -= 1;
      }
      if (depth === 1 && char !== "}") {
        body += char; // only the declaration's own level, not nested bodies
      }
      index += 1;
    }
    const kind = match[1];
    const name = match[2] as string;
    if (kind === "struct") {
      const fields: Array<SwiftField> = [];
      const field =
        /(static\s+)?\b(?:let|var)\s+(`?\w+`?)\s*:\s*([^=\n{]+)(\{\})?/g;
      for (
        let found = field.exec(body);
        found !== null;
        found = field.exec(body)
      ) {
        if (found[1] !== undefined || found[4] !== undefined) {
          continue; // static or computed: not part of the JSON
        }
        const fieldName = found[2] as string;
        fields.push({
          key: fieldName.replace(/`/g, ""),
          name: fieldName,
          type: (found[3] as string).replace(/\s+/g, ""),
        });
      }
      found.set(name, { kind: "struct", fields });
    }
    if (kind === "enum") {
      const cases: Array<string> = [];
      const line = /\bcase\s+([^\n]+)/g;
      for (
        let found = line.exec(body);
        found !== null;
        found = line.exec(body)
      ) {
        for (const part of (found[1] as string).split(",")) {
          const raw = /=\s*"([^"]*)"/.exec(part);
          if (raw !== null) {
            cases.push(raw[1] as string);
          } else {
            cases.push(part.trim().replace(/`/g, ""));
          }
        }
      }
      found.set(name, { kind: "enum", cases });
    }
  }
  return found;
}

// How a hand-written declaration differs from what TypeScript declares, if it does.
type ShapeDifferenceInput = {
  expected: SwiftShape;
  written: SwiftShape | undefined;
};
function shapeDifference(input: ShapeDifferenceInput): string | undefined {
  if (input.written === undefined) {
    return "it's missing";
  }
  if (input.expected.kind !== input.written.kind) {
    return `it should be a ${input.expected.kind}`;
  }
  if (input.expected.kind === "enum" && input.written.kind === "enum") {
    const expected = [...input.expected.cases].sort().join(", ");
    const written = [...input.written.cases].sort().join(", ");
    if (expected !== written) {
      return `its cases are ${written}, not ${expected}`;
    }
    return undefined;
  }
  if (input.expected.kind === "struct" && input.written.kind === "struct") {
    const expected = input.expected.fields
      .map((field): string => {
        return `${field.name.replace(/`/g, "")}: ${field.type}`;
      })
      .sort()
      .join(", ");
    const written = input.written.fields
      .map((field): string => {
        return `${field.name.replace(/`/g, "")}: ${field.type}`;
      })
      .sort()
      .join(", ");
    if (expected !== written) {
      return `its fields are { ${written} }, not { ${expected} }`;
    }
  }
  return undefined;
}

// One route as a Swift call: song.read(slug:) is GET /api/song/:slug.
type SwiftCall = {
  keys: Array<string>; // ["lyrics"] for song.lyrics.read
  verb: string; // "read"
  method: string; // "GET"
  route: string; // "/api/song/:slug", for its comment
  path: string; // the path as Swift text: /api/song/\(API.segment(slug))
  parameters: Array<SwiftField>; // what it takes: slug: String
  query: Array<SwiftField>;
  body: { type: string; fields: Array<SwiftField> } | undefined;
  value: string; // what a success carries: [Song]
};

// A call's function, inside its client struct.
type CallCodeInput = { call: SwiftCall; indent: string };
function callCode(input: CallCodeInput): Array<string> {
  const call = input.call;
  const parameters = call.parameters.map((parameter: SwiftField): string => {
    if (parameter.type.endsWith("?")) {
      return `${parameter.name}: ${parameter.type} = nil`;
    }
    return `${parameter.name}: ${parameter.type}`;
  });
  const options = [`method: "${call.method}"`, `path: "${call.path}"`];
  if (call.query.length > 0) {
    const items = call.query.map((field: SwiftField): string => {
      return `URLQueryItem(name: ${JSON.stringify(field.key)}, value: ${field.name})`;
    });
    options.push(`query: [${items.join(", ")}].filter { $0.value != nil }`);
  }
  if (call.body !== undefined) {
    const fields = call.body.fields.map((field: SwiftField): string => {
      const label = field.name.replace(/`/g, "");
      return `${label}: ${field.name}`;
    });
    options.push(`body: ${call.body.type}(${fields.join(", ")})`);
  }
  const i = input.indent;
  const lines = [
    `${i}// ${call.method} ${call.route}`,
    `${i}func ${call.verb}(${parameters.join(", ")}) async -> Result<${call.value}, AppError> {`,
  ];
  if (options.length === 2) {
    lines.push(`${i}  await API.shared.request(${options.join(", ")})`);
  } else {
    lines.push(`${i}  await API.shared.request(`);
    const last = options.length - 1;
    options.forEach((option: string, index: number): void => {
      if (index === last) {
        lines.push(`${i}    ${option}`);
        return;
      }
      lines.push(`${i}    ${option},`);
    });
    lines.push(`${i}  )`);
  }
  lines.push(`${i}}`);
  return lines;
}

// One client struct and the ones nested in it: SongClient, SongLyricsClient.
type ClientStructInput = {
  name: string; // "SongClient"
  calls: Array<SwiftCall>;
  depth: number; // how many keys deep this struct is
};
function clientStruct(input: ClientStructInput): Array<string> {
  const lines = [`struct ${input.name}: Sendable {`];
  const own = input.calls.filter((call: SwiftCall): boolean => {
    return call.keys.length === input.depth;
  });
  const nested: Array<string> = [];
  for (const call of input.calls) {
    const key = call.keys[input.depth];
    if (key !== undefined && !nested.includes(key)) {
      nested.push(key);
    }
  }
  const blocks: Array<Array<string>> = [];
  for (const key of nested) {
    const child = `${input.name.replace(/Client$/, "")}${typeName({ words: [key] })}Client`;
    const inside = input.calls.filter((call: SwiftCall): boolean => {
      return call.keys[input.depth] === key;
    });
    blocks.push([
      `  let ${swiftName({ name: key })} = ${child}()`,
      "",
      ...clientStruct({
        name: child,
        calls: inside,
        depth: input.depth + 1,
      }).map((line: string): string => {
        if (line.length === 0) {
          return line;
        }
        return `  ${line}`;
      }),
    ]);
  }
  for (const call of own) {
    blocks.push(callCode({ call, indent: "  " }));
  }
  blocks.forEach((block: Array<string>, index: number): void => {
    if (index > 0) {
      lines.push("");
    }
    lines.push(...block);
  });
  lines.push("}");
  return lines;
}

// song.client.swift: the domain's types as Codable structs, then the same
// calls as song.client.ts, reaching the API Worker.
type SwiftClientInput = {
  header: string; // the generated-file comment
  domain: string; // "song"
  declarations: Array<SwiftDeclaration>;
  calls: Array<SwiftCall>;
};
function swiftClient(input: SwiftClientInput): string {
  const lines = [input.header, "import Foundation", "import VHS", ""];
  if (input.declarations.length > 0) {
    lines.push(declarationsCode({ declarations: input.declarations }), "");
  }
  if (input.calls.length > 0) {
    const name = `${typeName({ words: [input.domain] })}Client`;
    lines.push(
      ...clientStruct({ name, calls: input.calls, depth: 0 }),
      "",
      `let ${swiftName({ name: input.domain })} = ${name}()`,
      "",
    );
  }
  return lines.join("\n");
}

export {
  type SchemaName,
  declarationCode,
  declarationsCode,
  declaredIn,
  ownName,
  schemaNameFor,
  schemaNamesOf,
  readSwiftDeclarations,
  shapeDifference,
  swiftName,
  swiftClient,
  swiftType,
  typeName,
  type SwiftCall,
  type SwiftDeclaration,
  type SwiftField,
  type SwiftShape,
  type Translation,
};
