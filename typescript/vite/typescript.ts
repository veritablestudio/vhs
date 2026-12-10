import { dirname, relative } from "node:path";
import type * as TypeScript from "typescript";
import {
  declaredIn,
  ownName,
  schemaNameFor,
  type SchemaName,
} from "./swift.ts";

type Ts = typeof TypeScript;

// What writing one client's types needs: the checker, the app's root, the
// client file's folder (for import paths), and the imports collected so far.
type TypeTranslation = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  root: string;
  clientDir: string;
  imports: Map<string, Set<string>>; // "./song.schema.ts" -> Song
  schemaNames: Array<SchemaName>; // the app's schema types, found by shape
};

// Whether a name can be written as is: slug, not "set-list".
type IsIdentifierInput = { name: string };
function isIdentifier(input: IsIdentifierInput): boolean {
  return /^[A-Za-z_$][\w$]*$/.test(input.name);
}

// A property's key in a type or object: slug, or "set-list" quoted.
type KeyInput = { name: string };
function key(input: KeyInput): string {
  if (isIdentifier({ name: input.name })) {
    return input.name;
  }
  return JSON.stringify(input.name);
}

// The import path from the client's folder to a file: "./song.schema.ts".
type ImportPathInput = {
  clientDir: string;
  file: string;
};
function importPath(input: ImportPathInput): string {
  const path = relative(input.clientDir, input.file);
  if (path.startsWith(".")) {
    return path;
  }
  return `./${path}`;
}

// Whether a type's declaring file exports it under this name.
type IsExportedInput = {
  translation: TypeTranslation;
  type: TypeScript.Type;
  name: string;
};
function isExported(input: IsExportedInput): boolean {
  const checker = input.translation.checker;
  let symbol = input.type.aliasSymbol;
  if (symbol === undefined) {
    symbol = input.type.getSymbol();
  }
  const declaration = symbol?.declarations?.[0];
  if (declaration === undefined) {
    return false;
  }
  const module = checker.getSymbolAtLocation(declaration.getSourceFile());
  if (module === undefined) {
    return false;
  }
  return checker.getExportsOfModule(module).some((exported): boolean => {
    return exported.name === input.name;
  });
}

// The app's own exported name for a type, if it has one the client can
// import: Song from song.schema.ts, not a library's type or a private one.
type ImportableNameInput = {
  translation: TypeTranslation;
  type: TypeScript.Type;
};
function importableName(input: ImportableNameInput): string | undefined {
  const name = ownName({
    checker: input.translation.checker,
    schemaNames: input.translation.schemaNames,
    type: input.type,
  });
  const file = declaredIn({
    checker: input.translation.checker,
    schemaNames: input.translation.schemaNames,
    type: input.type,
  });
  if (name === undefined || file === undefined) {
    return undefined;
  }
  const inside = relative(input.translation.root, file); // "src/domain/song/song.schema.ts"
  const inApp = inside.startsWith("src/") && !inside.includes("node_modules");
  if (!inApp) {
    return undefined;
  }
  const fromSchema =
    schemaNameFor({
      checker: input.translation.checker,
      schemaNames: input.translation.schemaNames,
      type: input.type,
    }) !== undefined; // exported
  if (
    !fromSchema &&
    !isExported({ translation: input.translation, type: input.type, name })
  ) {
    return undefined;
  }
  const path = importPath({ clientDir: input.translation.clientDir, file });
  let names = input.translation.imports.get(path);
  if (names === undefined) {
    names = new Set();
    input.translation.imports.set(path, names);
  }
  names.add(name);
  return name;
}

// A route's TypeScript type as plain text for the client: the app's own
// named types by name (imported), everything else written out.
type TypeTextInput = {
  translation: TypeTranslation;
  type: TypeScript.Type;
};
function typeText(input: TypeTextInput): string {
  const ts = input.translation.ts;
  const checker = input.translation.checker;
  const type = input.type;
  const flags = type.flags;

  const named = importableName(input);
  if (named !== undefined) {
    return named;
  }

  if (type.isUnion()) {
    let parts = type.types;
    const isBoolean = (part: TypeScript.Type): boolean => {
      return (part.flags & ts.TypeFlags.BooleanLiteral) !== 0;
    };
    const texts: Array<string> = [];
    if (parts.filter(isBoolean).length === 2) {
      texts.push("boolean"); // true | false
      parts = parts.filter((part): boolean => {
        return !isBoolean(part);
      });
    }
    const nothing = ts.TypeFlags.Null | ts.TypeFlags.Undefined;
    const isNothing = (part: TypeScript.Type): boolean => {
      return (part.flags & nothing) !== 0;
    };
    const ordered = [
      ...parts.filter((part): boolean => {
        return !isNothing(part);
      }),
      ...parts.filter(isNothing), // number | null, the way people write it
    ];
    for (const part of ordered) {
      const text = typeText({ ...input, type: part });
      if (!texts.includes(text)) {
        texts.push(text);
      }
    }
    return texts.join(" | ");
  }

  if ((flags & ts.TypeFlags.StringLiteral) !== 0) {
    return JSON.stringify((type as TypeScript.StringLiteralType).value);
  }
  if ((flags & ts.TypeFlags.NumberLiteral) !== 0) {
    return String((type as TypeScript.NumberLiteralType).value);
  }
  const simple: Array<[number, string]> = [
    [ts.TypeFlags.String | ts.TypeFlags.TemplateLiteral, "string"],
    [ts.TypeFlags.Number, "number"],
    [ts.TypeFlags.Boolean, "boolean"],
    [ts.TypeFlags.BooleanLiteral, checker.typeToString(type)], // true or false
    [ts.TypeFlags.Null, "null"],
    [ts.TypeFlags.Undefined | ts.TypeFlags.Void, "undefined"],
  ];
  for (const [flag, text] of simple) {
    if ((flags & flag) !== 0) {
      return text;
    }
  }
  if ((flags & ts.TypeFlags.Object) === 0) {
    return "unknown";
  }

  if (checker.isArrayType(type)) {
    const item = checker.getTypeArguments(type as TypeScript.TypeReference)[0];
    return `Array<${typeText({ ...input, type: item as TypeScript.Type })}>`;
  }
  const properties = checker.getPropertiesOfType(type);
  const index = checker.getIndexInfosOfType(type)[0];
  if (properties.length === 0 && index !== undefined) {
    return `Record<string, ${typeText({ ...input, type: index.type })}>`;
  }
  const fields = properties.map((property): string => {
    let propertyType = checker.getTypeOfSymbol(property);
    let mark = "";
    if ((property.flags & ts.SymbolFlags.Optional) !== 0) {
      mark = "?"; // ? already means it can be undefined
      propertyType = checker.getNonNullableType(propertyType);
    }
    const text = typeText({ ...input, type: propertyType });
    return `${key({ name: property.name })}${mark}: ${text}`;
  });
  return `{ ${fields.join("; ")} }`;
}

// The client's type imports, one line per file, in a steady order.
type ImportLinesInput = { imports: Map<string, Set<string>> };
function importLines(input: ImportLinesInput): Array<string> {
  return [...input.imports.entries()]
    .sort(([a], [b]): number => {
      return a.localeCompare(b);
    })
    .map(([path, names]): string => {
      const sorted = [...names].sort();
      return `import type { ${sorted.join(", ")} } from ${JSON.stringify(path)};`;
    });
}

// A fresh translation for one client file.
type TypeTranslationInput = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  root: string;
  clientFile: string;
  schemaNames: Array<SchemaName>;
};
function typeTranslation(input: TypeTranslationInput): TypeTranslation {
  return {
    ts: input.ts,
    checker: input.checker,
    root: input.root,
    clientDir: dirname(input.clientFile),
    imports: new Map(),
    schemaNames: input.schemaNames,
  };
}

export {
  importLines,
  isIdentifier,
  key,
  typeText,
  typeTranslation,
  type TypeTranslation,
};
