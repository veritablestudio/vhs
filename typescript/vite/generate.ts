import { access, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import type * as TypeScript from "typescript";
import { GENERATED, type Domain } from "./domain.ts";
import {
  schemaNamesOf,
  declarationCode,
  declarationsCode,
  readSwiftDeclarations,
  shapeDifference,
  swiftClient,
  swiftName,
  swiftType,
  typeName,
  type SchemaName,
  type SwiftCall,
  type SwiftDeclaration,
  type SwiftField,
  type Translation,
} from "./swift.ts";
import {
  importLines,
  isIdentifier,
  key,
  typeText,
  typeTranslation,
  type TypeTranslation,
} from "./typescript.ts";

type Ts = typeof TypeScript;

// The HTTP methods a route can answer, as Hono's client names them.
const METHODS = ["get", "post", "put", "patch", "delete"];

// One route, as its domain's client needs it.
type Endpoint = {
  method: string; // "get"
  path: string; // "/:slug", relative to the domain
  params: Array<string>;
  query: Array<string>;
  json: Array<string>;
  request: TypeScript.Type; // everything the route takes, typed
  outputs: Array<TypeScript.Type>; // one per response the route can send
};

// A client function's place in the client object: song.lyrics.read.
type ClientName = {
  keys: Array<string>; // ["lyrics"]
  verb: string; // "read"
};

// The names of a type's properties, or none when it has no such part.
type PartKeysInput = {
  checker: TypeScript.TypeChecker;
  input: TypeScript.Type;
  part: string;
};
function partKeys(input: PartKeysInput): Array<string> {
  const property = input.checker.getPropertyOfType(input.input, input.part);
  if (property === undefined) {
    return [];
  }
  const type = input.checker.getTypeOfSymbol(property);
  return input.checker.getPropertiesOfType(type).map((key): string => {
    return key.name;
  });
}

// Every route in a route file, read from its default export's Hono type.
type ReadEndpointsInput = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  source: TypeScript.SourceFile;
};
function readEndpoints(input: ReadEndpointsInput): Array<Endpoint> {
  const checker = input.checker;
  const module = checker.getSymbolAtLocation(input.source);
  if (module === undefined) {
    return [];
  }
  const exported = checker.getExportsOfModule(module).find((symbol) => {
    return symbol.name === "default";
  });
  if (exported === undefined) {
    return [];
  }
  const hono = checker.getTypeOfSymbol(exported) as TypeScript.TypeReference;
  const schema = checker.getTypeArguments(hono)[1]; // Hono<Env, Schema, Base>
  if (schema === undefined) {
    return [];
  }

  const endpoints: Array<Endpoint> = [];
  for (const path of checker.getPropertiesOfType(schema)) {
    const methods = checker.getTypeOfSymbol(path);
    for (const method of checker.getPropertiesOfType(methods)) {
      const type = checker.getTypeOfSymbol(method);
      let responses = [type];
      if (type.isUnion()) {
        responses = type.types;
      }
      const first = responses[0];
      const inputProperty = checker.getPropertyOfType(first, "input");
      if (inputProperty === undefined) {
        continue;
      }
      const request = checker.getTypeOfSymbol(inputProperty);
      endpoints.push({
        method: method.name.slice(1), // "$get" is "get"
        path: path.name,
        params: partKeys({ checker, input: request, part: "param" }),
        query: partKeys({ checker, input: request, part: "query" }),
        json: partKeys({ checker, input: request, part: "json" }),
        request,
        outputs: responses.map((response): TypeScript.Type => {
          const output = checker.getPropertyOfType(response, "output");
          return checker.getTypeOfSymbol(output as TypeScript.Symbol);
        }),
      });
    }
  }
  return endpoints;
}

// A path's parts: "/:slug/lyrics" is [":slug", "lyrics"], and "/" is [].
type SegmentsInput = { path: string };
function segments(input: SegmentsInput): Array<string> {
  return input.path.split("/").filter((segment: string): boolean => {
    return segment.length > 0;
  });
}

// A route's client name: GET / is list, GET /:slug is read, POST / is create,
// PUT or PATCH is update, DELETE is remove; plain path parts nest.
type ClientNameInput = { endpoint: Endpoint };
function clientName(input: ClientNameInput): ClientName {
  const parts = segments({ path: input.endpoint.path });
  const keys = parts.filter((part: string): boolean => {
    return !part.startsWith(":");
  });
  const last = parts[parts.length - 1];
  const endsAtOne = last !== undefined && last.startsWith(":");

  let verb = "remove";
  if (input.endpoint.method === "get" && endsAtOne) {
    verb = "read";
  }
  if (input.endpoint.method === "get" && !endsAtOne) {
    verb = "list";
  }
  if (input.endpoint.method === "post") {
    verb = "create";
  }
  if (input.endpoint.method === "put" || input.endpoint.method === "patch") {
    verb = "update";
  }
  return { keys, verb };
}

// A name in camelCase: "set-list" and ["lyrics", "read"] both read as words.
type CamelCaseInput = { words: Array<string> };
function camelCase(input: CamelCaseInput): string {
  const words = input.words.flatMap((word: string): Array<string> => {
    return word.split(/[-_]/);
  });
  return words
    .map((word: string, index: number): string => {
      if (index === 0) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join("");
}

// A name in PascalCase, for types: ["read", "input"] is ReadInput.
type PascalCaseInput = { words: Array<string> };
function pascalCase(input: PascalCaseInput): string {
  const name = camelCase({ words: input.words });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Two routes that would get the same client name, as messages.
type NameClashesInput = {
  domain: Domain;
  endpoints: Array<Endpoint>;
};
function nameClashes(input: NameClashesInput): Array<string> {
  const seen: Record<string, string> = {};
  const clashes: Array<string> = [];
  for (const endpoint of input.endpoints) {
    const name = clientName({ endpoint });
    const full = [...name.keys, name.verb].join(".");
    const route = `${endpoint.method.toUpperCase()} ${endpoint.path}`;
    const other = seen[full];
    if (other !== undefined) {
      clashes.push(
        `${input.domain.dir}/${input.domain.name}.route.ts: ${other} and ${route} would both be ${input.domain.name}.${full}. Give one its own path part, like /${input.domain.name}/featured.`,
      );
    }
    seen[full] = route;
  }
  return clashes;
}

// What a route's success carries: Result<Song[]> carries Song[]. Null for a
// Result with no value; undefined when the route doesn't answer a Result.
type ValueTypeInput = {
  checker: TypeScript.TypeChecker;
  endpoint: Endpoint;
};
function valueType(input: ValueTypeInput): TypeScript.Type | null | undefined {
  let answersResult = false;
  for (const output of input.endpoint.outputs) {
    let members = [output];
    if (output.isUnion()) {
      members = output.types;
    }
    for (const member of members) {
      if (input.checker.getPropertyOfType(member, "ok") !== undefined) {
        answersResult = true;
      }
      const property = input.checker.getPropertyOfType(member, "value");
      if (property !== undefined) {
        return input.checker.getTypeOfSymbol(property);
      }
    }
  }
  if (answersResult) {
    return null; // a Result with no value, like success()
  }
  return undefined;
}

// How code reads one input field: input.slug, or input["set-list"].
type FieldAccessInput = { name: string };
function fieldAccess(input: FieldAccessInput): string {
  if (isIdentifier({ name: input.name })) {
    return `.${input.name}`;
  }
  return `[${JSON.stringify(input.name)}]`;
}

// A route's path as a template the client fills in: "/:slug" is
// `/api/song/${segment({ value: input.slug })}`.
type RequestPathInput = {
  domain: Domain;
  endpoint: Endpoint;
};
function requestPath(input: RequestPathInput): string {
  const parts = segments({ path: input.endpoint.path }).map(
    (part: string): string => {
      if (!part.startsWith(":")) {
        return `/${part}`;
      }
      const param = part
        .slice(1)
        .replace(/\{.*\}$/, "")
        .replace(/\?$/, "");
      return `/\${segment({ value: input${fieldAccess({ name: param })} })}`;
    },
  );
  return `\`/api${input.domain.path}${parts.join("")}\``;
}

// The fields of a request's query or body: { q: input.q }.
type FieldsCodeInput = { names: Array<string> };
function fieldsCode(input: FieldsCodeInput): string {
  const fields = input.names.map((name: string): string => {
    return `${key({ name })}: input${fieldAccess({ name })}`;
  });
  return `{ ${fields.join(", ")} }`;
}

// The channels a read listens to: its domain, or the first thing its path
// names. GET / is "song"; GET /:slug is `song/${input.slug}`.
type ChannelsCodeInput = {
  domain: Domain;
  endpoint: Endpoint;
  functionName: string;
  inputType: string;
};
function channelsCode(input: ChannelsCodeInput): string {
  const where = `${input.functionName}.channels`;
  const first = segments({ path: input.endpoint.path }).find(
    (part: string): boolean => {
      return part.startsWith(":");
    },
  );
  if (first === undefined) {
    const channel = JSON.stringify(input.domain.name);
    return `${where} = (): Array<string> => { return [${channel}]; }; // what refreshes it`;
  }
  const param = first
    .slice(1)
    .replace(/\{.*\}$/, "")
    .replace(/\?$/, "");
  const channel = `\`${input.domain.name}/\${input${fieldAccess({ name: param })}}\``;
  return `${where} = (input: ${input.inputType}): Array<string> => { return [${channel}]; }; // what refreshes it`;
}

// song.client.ts: one function per route, named like the service's, each a
// request() with its types written out, plus every type those functions use,
// so pages import a domain only from here. Nothing in it comes from Hono.
type TypescriptClientInput = {
  translation: TypeTranslation;
  domain: Domain;
  endpoints: Array<Endpoint>;
  problems: Array<string>;
};
function typescriptClient(input: TypescriptClientInput): string {
  const checker = input.translation.checker;
  const ts = input.translation.ts;
  const routeFile = `${input.domain.name}.route.ts`;
  const where = `${input.domain.dir}/${routeFile}`;
  const body: Array<string> = [];
  const inputTypes: Array<string> = [];
  let usesSegment = false;

  const tree: Record<string, unknown> = {};
  for (const endpoint of input.endpoints) {
    const name = clientName({ endpoint });
    const functionName = camelCase({ words: [...name.keys, name.verb] });
    const method = endpoint.method.toUpperCase();
    const route = `${method} /api${input.domain.path}${endpoint.path.replace(/\/$/, "")}`;

    const value = valueType({ checker, endpoint });
    if (value === undefined) {
      input.problems.push(
        `${where}: ${method} ${endpoint.path} doesn't answer a Result, so its client can't read it. Answer with jsonFromResult.`,
      );
      continue;
    }
    let valueText = "undefined";
    if (value !== null) {
      valueText = typeText({ translation: input.translation, type: value });
    }

    const inputFields: Array<string> = endpoint.params.map(
      (param: string): string => {
        return `${key({ name: param })}: string`;
      },
    );
    const request = [
      `method: ${JSON.stringify(method)}`,
      `path: ${requestPath({ domain: input.domain, endpoint })}`,
    ];
    if (endpoint.params.length > 0) {
      usesSegment = true;
    }
    for (const part of ["query", "json"]) {
      const property = checker.getPropertyOfType(endpoint.request, part);
      if (property === undefined) {
        continue;
      }
      const partType = checker.getTypeOfSymbol(property);
      const names: Array<string> = [];
      for (const field of checker.getPropertiesOfType(partType)) {
        names.push(field.name);
        let fieldType = checker.getTypeOfSymbol(field);
        let mark = "";
        if ((field.flags & ts.SymbolFlags.Optional) !== 0) {
          mark = "?";
          fieldType = checker.getNonNullableType(fieldType);
        }
        let text = "string"; // a query's values are text
        if (part === "json") {
          text = typeText({ translation: input.translation, type: fieldType });
        }
        inputFields.push(`${key({ name: field.name })}${mark}: ${text}`);
      }
      let field = "query";
      if (part === "json") {
        field = "body";
      }
      request.push(`${field}: ${fieldsCode({ names })}`);
    }

    const returns = `Promise<Result<${valueText}>>`;
    const call = `request<${valueText}>({ ${request.join(", ")} })`;
    body.push("", `// ${route}`);
    if (inputFields.length === 0) {
      body.push(
        `function ${functionName}(): ${returns} {`,
        `  return ${call};`,
        "}",
      );
    } else {
      const inputType = pascalCase({
        words: [input.domain.name, functionName, "input"],
      });
      inputTypes.push(inputType);
      body.push(
        `type ${inputType} = { ${inputFields.join("; ")} };`,
        `function ${functionName}(input: ${inputType}): ${returns} {`,
        `  return ${call};`,
        "}",
      );
    }
    if (endpoint.method === "get") {
      const queryKey = [input.domain.name, ...name.keys, name.verb].join(".");
      body.push(
        `${functionName}.key = ${JSON.stringify(queryKey)}; // for useQuery`,
      );
      const inputType = pascalCase({
        words: [input.domain.name, functionName, "input"],
      });
      body.push(
        channelsCode({
          domain: input.domain,
          endpoint,
          functionName,
          inputType,
        }),
      );
    }

    let branch = tree;
    for (const treeKey of name.keys) {
      if (branch[treeKey] === undefined) {
        branch[treeKey] = {};
      }
      branch = branch[treeKey] as Record<string, unknown>;
    }
    branch[name.verb] = functionName;
  }

  let runtime = "request";
  if (usesSegment) {
    runtime = "request, segment";
  }
  const domainName = camelCase({ words: [input.domain.name] });
  const imported = [...input.translation.imports.values()].flatMap(
    (names: Set<string>): Array<string> => {
      return [...names];
    },
  );
  const types = [...new Set([...imported, ...inputTypes])].sort();
  const exported = [
    domainName,
    ...types.map((name: string): string => {
      return `type ${name}`;
    }),
  ];
  return [
    `${GENERATED} from ${routeFile}. DO NOT EDIT.`,
    `import { ${runtime}, type Result } from "@veritable/vhs";`,
    ...importLines({ imports: input.translation.imports }),
    ...body,
    "",
    `const ${domainName} = ${objectCode({ tree })};`,
    "",
    `export { ${exported.join(", ")} };`,
    "",
  ].join("\n");
}

// The client object's code: { list, read, lyrics: { read: lyricsRead } }.
type ObjectCodeInput = { tree: Record<string, unknown> };
function objectCode(input: ObjectCodeInput): string {
  const fields = Object.entries(input.tree).map(
    ([key, value]: [string, unknown]): string => {
      if (typeof value === "string") {
        if (value === key) {
          return key;
        }
        return `${key}: ${value}`;
      }
      return `${key}: ${objectCode({ tree: value as Record<string, unknown> })}`;
    },
  );
  return `{ ${fields.join(", ")} }`;
}

// Writes a file only when its text changed, so saving never churns.
type WriteIfChangedInput = {
  file: string;
  text: string;
};
async function writeIfChanged(input: WriteIfChangedInput): Promise<boolean> {
  let current: string | undefined = undefined;
  try {
    current = await readFile(input.file, "utf8");
  } catch {
    current = undefined;
  }
  if (current === input.text) {
    return false;
  }
  await writeFile(input.file, input.text);
  return true;
}

// Deletes a file VHS wrote earlier for routes that are gone, never one of yours.
type RemoveGeneratedInput = { file: string };
async function removeGenerated(input: RemoveGeneratedInput): Promise<void> {
  let current: string;
  try {
    current = await readFile(input.file, "utf8");
  } catch {
    return;
  }
  if (current.startsWith(GENERATED)) {
    await rm(input.file);
  }
}

// The type checker for the app's route files, reusing the last one's work.
let previousProgram: TypeScript.Program | undefined = undefined;
type ProgramInput = {
  ts: Ts;
  root: string;
  files: Array<string>;
};
function program(input: ProgramInput): TypeScript.Program {
  const config = input.ts.getParsedCommandLineOfConfigFile(
    join(input.root, "tsconfig.json"),
    {},
    {
      ...input.ts.sys,
      onUnRecoverableConfigFileDiagnostic: (): void => {}, // VHS reads what it can
    },
  );
  let options: TypeScript.CompilerOptions = {};
  if (config !== undefined) {
    options = config.options;
  }
  const next = input.ts.createProgram(
    input.files,
    { ...options, noEmit: true },
    undefined,
    previousProgram,
  );
  previousProgram = next;
  return next;
}

// Whether a file is there.
type ExistsInput = { file: string };
async function exists(input: ExistsInput): Promise<boolean> {
  try {
    await access(input.file);
    return true;
  } catch {
    return false;
  }
}

// The app's context, in TypeScript and, written by hand, in Swift.
const CONTEXT_TS = "src/app/context.ts";
const CONTEXT_SWIFT = "src/app/context.swift";

// What a route's success carries, as a Swift type: Result<Song[]> is [Song].
// A route that doesn't answer a Result can't be read on iOS.
type SwiftValueInput = {
  translation: Translation;
  endpoint: Endpoint;
  hint: string;
};
function swiftValue(input: SwiftValueInput): string {
  const ts = input.translation.ts;
  const checker = input.translation.checker;
  let value: TypeScript.Type | undefined = undefined;
  let answersResult = false;
  for (const output of input.endpoint.outputs) {
    let members = [output];
    if (output.isUnion()) {
      members = output.types;
    }
    for (const member of members) {
      if (checker.getPropertyOfType(member, "ok") !== undefined) {
        answersResult = true;
      }
      const property = checker.getPropertyOfType(member, "value");
      if (property !== undefined && value === undefined) {
        value = checker.getTypeOfSymbol(property);
      }
    }
  }
  if (!answersResult) {
    input.translation.problems.push(
      `${input.translation.where}: ${input.endpoint.method.toUpperCase()} ${input.endpoint.path} doesn't answer a Result, so iOS can't read it. Answer with jsonFromResult.`,
    );
    return "Never";
  }
  const nothing = ts.TypeFlags.Undefined | ts.TypeFlags.Void;
  if (value === undefined || (value.flags & nothing) !== 0) {
    return "Empty";
  }
  return swiftType({
    translation: input.translation,
    type: value,
    hint: input.hint,
  });
}

// One route as a Swift call, its types declared as it goes.
type SwiftCallInput = {
  translation: Translation;
  domain: Domain;
  endpoint: Endpoint;
};
function swiftCall(input: SwiftCallInput): SwiftCall {
  const checker = input.translation.checker;
  const endpoint = input.endpoint;
  const name = clientName({ endpoint });
  const words = [input.domain.name, ...name.keys, name.verb];

  const route = `/api${input.domain.path}${endpoint.path}`.replace(/\/$/, "");
  const path = segments({ path: endpoint.path })
    .map((part: string): string => {
      if (!part.startsWith(":")) {
        return `/${part}`;
      }
      const param = part
        .slice(1)
        .replace(/\{.*\}$/, "")
        .replace(/\?$/, "");
      return `/\\(API.segment(${swiftName({ name: param })}))`;
    })
    .join("");
  const parameters: Array<SwiftField> = endpoint.params.map(
    (param: string): SwiftField => {
      return { key: param, name: swiftName({ name: param }), type: "String" };
    },
  );

  const query: Array<SwiftField> = [];
  const queryProperty = checker.getPropertyOfType(endpoint.request, "query");
  if (queryProperty !== undefined) {
    const queryType = checker.getTypeOfSymbol(queryProperty);
    for (const property of checker.getPropertiesOfType(queryType)) {
      let type = "String";
      if ((property.flags & input.translation.ts.SymbolFlags.Optional) !== 0) {
        type = "String?";
      }
      query.push({
        key: property.name,
        name: swiftName({ name: property.name }),
        type,
      });
    }
  }
  parameters.push(...query);

  let body: SwiftCall["body"] = undefined;
  const jsonProperty = checker.getPropertyOfType(endpoint.request, "json");
  if (jsonProperty !== undefined) {
    const type = swiftType({
      translation: input.translation,
      type: checker.getTypeOfSymbol(jsonProperty),
      hint: typeName({ words: [...words, "body"] }),
    });
    const declaration = input.translation.declarations.get(type);
    if (declaration === undefined || declaration.shape.kind !== "struct") {
      input.translation.problems.push(
        `${input.translation.where}: ${endpoint.method.toUpperCase()} ${endpoint.path} takes JSON that isn't an object. Send an object, like { title }.`,
      );
    } else {
      body = { type, fields: declaration.shape.fields };
      parameters.push(...declaration.shape.fields);
    }
  }

  return {
    keys: name.keys.map((key: string): string => {
      return camelCase({ words: [key] });
    }),
    verb: name.verb,
    method: endpoint.method.toUpperCase(),
    route,
    path: `/api${input.domain.path}${path}`,
    parameters,
    query,
    body,
    value: swiftValue({
      translation: input.translation,
      endpoint,
      hint: typeName({ words }),
    }),
  };
}

// The domain a file is in: the deepest whose folder holds it.
type DomainOfInput = {
  root: string;
  domains: Array<Domain>;
  file: string | undefined;
};
function domainOf(input: DomainOfInput): Domain | undefined {
  let found: Domain | undefined = undefined;
  for (const domain of input.domains) {
    const dir = `${join(input.root, domain.dir)}/`;
    if (input.file === undefined || !input.file.startsWith(dir)) {
      continue;
    }
    if (found === undefined || domain.dir.length > found.dir.length) {
      found = domain;
    }
  }
  return found;
}

// Each domain's song.client.swift: its types, then its calls. A type goes in
// the client of the domain that declares it, or else the first that sends
// it; context.ts's types are context.swift's.
type GenerateSwiftInput = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>;
  root: string;
  domains: Array<Domain>;
  endpointsOf: Map<Domain, Array<Endpoint>>;
};
async function generateSwift(input: GenerateSwiftInput): Promise<Generated> {
  const translation: Translation = {
    ts: input.ts,
    checker: input.checker,
    schemaNames: input.schemaNames,
    declarations: new Map(),
    problems: [],
    where: "",
  };
  const sentBy = new Map<string, Domain>();
  const callsOf = new Map<Domain, Array<SwiftCall>>();
  for (const [domain, endpoints] of input.endpointsOf) {
    translation.where = `${domain.dir}/${domain.name}.route.ts`;
    const before = new Set(translation.declarations.keys());
    callsOf.set(
      domain,
      endpoints.map((endpoint: Endpoint): SwiftCall => {
        return swiftCall({ translation, domain, endpoint });
      }),
    );
    for (const name of translation.declarations.keys()) {
      if (!before.has(name)) {
        sentBy.set(name, domain);
      }
    }
  }
  if (translation.problems.length > 0) {
    return { problems: translation.problems, changed: [] };
  }

  const schemaOf = new Map<Domain, Array<SwiftDeclaration>>();
  for (const declaration of translation.declarations.values()) {
    if (declaration.file === join(input.root, CONTEXT_TS)) {
      continue;
    }
    let owner = domainOf({
      root: input.root,
      domains: input.domains,
      file: declaration.file,
    });
    if (owner === undefined) {
      owner = sentBy.get(declaration.name);
    }
    if (owner === undefined) {
      continue;
    }
    let list = schemaOf.get(owner);
    if (list === undefined) {
      list = [];
      schemaOf.set(owner, list);
    }
    list.push(declaration);
  }

  const changed: Array<string> = [];
  for (const domain of input.domains) {
    const clientFile = join(
      input.root,
      domain.dir,
      `${domain.name}.client.swift`,
    );
    let declarations = schemaOf.get(domain);
    let calls = callsOf.get(domain);
    if (declarations === undefined && calls === undefined) {
      await removeGenerated({ file: clientFile });
      continue;
    }
    let from = `${domain.name}.route.ts`;
    if (calls === undefined) {
      from = `the ${domain.name} domain's types`;
      calls = [];
    }
    if (declarations === undefined) {
      declarations = [];
    }
    const text = swiftClient({
      header: `${GENERATED} from ${from}. DO NOT EDIT.`,
      domain: domain.name,
      declarations,
      calls,
    });
    if (await writeIfChanged({ file: clientFile, text })) {
      changed.push(clientFile);
    }
  }
  return { problems: [], changed };
}

// Whether the hand-written context.swift matches context.ts's Context, field
// for field. When it doesn't, the message shows what to write.
type ContextProblemsInput = {
  ts: Ts;
  checker: TypeScript.TypeChecker;
  schemaNames: Array<SchemaName>;
  root: string;
  source: TypeScript.SourceFile;
};
async function contextProblems(
  input: ContextProblemsInput,
): Promise<Array<string>> {
  const checker = input.checker;
  const module = checker.getSymbolAtLocation(input.source);
  if (module === undefined) {
    return [];
  }
  let symbol = checker.getExportsOfModule(module).find((exported): boolean => {
    return exported.name === "Context";
  });
  if (symbol === undefined) {
    return [
      `${CONTEXT_TS}: export your Context type, like export { type Context }.`,
    ];
  }
  if ((symbol.flags & input.ts.SymbolFlags.Alias) !== 0) {
    symbol = checker.getAliasedSymbol(symbol);
  }
  const translation: Translation = {
    ts: input.ts,
    checker,
    schemaNames: input.schemaNames,
    declarations: new Map(),
    problems: [],
    where: CONTEXT_TS,
  };
  swiftType({
    translation,
    type: checker.getDeclaredTypeOfSymbol(symbol),
    hint: "Context",
  });
  if (translation.problems.length > 0) {
    return translation.problems;
  }
  const expected = [...translation.declarations.values()];

  let text: string;
  try {
    text = await readFile(join(input.root, CONTEXT_SWIFT), "utf8");
  } catch {
    return [
      `${CONTEXT_SWIFT}: the app builds for iOS, so write context.ts's types in Swift here:\n\n${declarationsCode({ declarations: expected })}\n`,
    ];
  }
  const written = readSwiftDeclarations({ text });
  const problems: Array<string> = [];
  for (const declaration of expected) {
    const difference = shapeDifference({
      expected: declaration.shape,
      written: written.get(declaration.name),
    });
    if (difference !== undefined) {
      problems.push(
        `${CONTEXT_SWIFT}: ${declaration.name} doesn't match context.ts: ${difference}. Write it as:\n\n${declarationCode({ declaration })}\n`,
      );
    }
  }
  return problems;
}

// Writes every domain's clients from its routes. Returns what's wrong, if
// anything, and which files it changed.
type GenerateClientsInput = {
  root: string;
  domains: Array<Domain>;
};
type Generated = {
  problems: Array<string>;
  changed: Array<string>;
};
async function generateClients(
  input: GenerateClientsInput,
): Promise<Generated> {
  const ts = createRequire(import.meta.url)("typescript") as Ts; // a CommonJS package
  const withRoutes: Array<Domain> = [];
  const routeFiles: Array<string> = [];
  for (const domain of input.domains) {
    const file = join(input.root, domain.dir, `${domain.name}.route.ts`);
    try {
      await readFile(file);
      withRoutes.push(domain);
      routeFiles.push(file);
    } catch {
      await removeGenerated({
        file: join(input.root, domain.dir, `${domain.name}.client.ts`),
      });
    }
  }

  const contextFile = join(input.root, CONTEXT_TS);
  const hasSwift = await exists({ file: join(input.root, "Package.swift") });
  const hasContext = await exists({ file: contextFile });
  const files = [...routeFiles];
  if (hasSwift && hasContext) {
    files.push(contextFile);
  }
  const checked = program({
    ts,
    root: input.root,
    files,
  });
  const checker = checked.getTypeChecker();
  const schemaNames = schemaNamesOf({
    ts,
    checker,
    files: checked.getSourceFiles().filter((file): boolean => {
      return file.fileName.endsWith(".schema.ts");
    }),
  });
  const problems: Array<string> = [];
  const changed: Array<string> = [];
  const endpointsOf = new Map<Domain, Array<Endpoint>>();
  for (const domain of withRoutes) {
    const routeFile = join(input.root, domain.dir, `${domain.name}.route.ts`);
    const source = checked.getSourceFile(routeFile);
    if (source === undefined) {
      continue;
    }
    const endpoints = readEndpoints({ ts, checker, source }).filter(
      (endpoint: Endpoint): boolean => {
        return METHODS.includes(endpoint.method);
      },
    );
    const clashes = nameClashes({ domain, endpoints });
    if (clashes.length > 0) {
      problems.push(...clashes);
      continue;
    }
    endpointsOf.set(domain, endpoints);
    const file = join(input.root, domain.dir, `${domain.name}.client.ts`);
    const translation = typeTranslation({
      ts,
      checker,
      root: input.root,
      clientFile: file,
      schemaNames,
    });
    const text = typescriptClient({ translation, domain, endpoints, problems });
    if (await writeIfChanged({ file, text })) {
      changed.push(file);
    }
  }

  if (!hasSwift) {
    for (const domain of input.domains) {
      await removeGenerated({
        file: join(input.root, domain.dir, `${domain.name}.client.swift`),
      });
    }
    return { problems, changed };
  }
  const swift = await generateSwift({
    ts,
    checker,
    schemaNames,
    root: input.root,
    domains: input.domains,
    endpointsOf,
  });
  problems.push(...swift.problems);
  changed.push(...swift.changed);
  if (hasContext) {
    const source = checked.getSourceFile(contextFile);
    if (source !== undefined) {
      problems.push(
        ...(await contextProblems({
          ts,
          checker,
          schemaNames,
          root: input.root,
          source,
        })),
      );
    }
  }
  return { problems, changed };
}

export {
  camelCase,
  pascalCase,
  clientName,
  generateClients,
  readEndpoints,
  typescriptClient,
  type Endpoint,
};
