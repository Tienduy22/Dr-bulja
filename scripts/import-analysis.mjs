import { extname } from "node:path";

let astDependenciesPromise = null;

async function loadAstDependencies() {
  astDependenciesPromise ??= Promise.all([
    import("@astrojs/compiler-rs"),
    import("typescript"),
  ]).then(([astroCompiler, typescriptModule]) => ({
    parseAstro: astroCompiler.parse,
    ts: typescriptModule.default ?? typescriptModule,
  }));
  return astDependenciesPromise;
}

function lineFromOffset(source, offset) {
  if (!Number.isInteger(offset) || offset < 0) return null;
  let line = 1;
  for (let index = 0; index < offset && index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) line += 1;
  }
  return line;
}

function emptyParsedImport() {
  return {
    typeOnly: false,
    defaultLocal: null,
    namespaceLocal: null,
    named: [],
  };
}

function finishStaticImportEnd(source, end, start) {
  let cursor = end;

  while (cursor < source.length && (source[cursor] === " " || source[cursor] === "\t")) {
    cursor += 1;
  }

  if (source[cursor] === ";") {
    cursor += 1;
    while (cursor < source.length && (source[cursor] === " " || source[cursor] === "\t")) {
      cursor += 1;
    }
  }

  if (source[cursor] === "/" && source[cursor + 1] === "/") return cursor;
  if (source[cursor] === "\r" && source[cursor + 1] === "\n") return cursor + 2;
  if (source[cursor] === "\n") return cursor + 1;
  if (cursor >= source.length) return cursor;
  return null;
}

export function parseLegacyImportClause(clause) {
  if (!clause) return emptyParsedImport();

  let value = clause.trim();
  let typeOnly = false;

  if (value.startsWith("type ")) {
    typeOnly = true;
    value = value.slice(5).trim();
  }

  if (value.startsWith("* as ")) {
    return {
      typeOnly,
      defaultLocal: null,
      namespaceLocal: value.slice(5).trim(),
      named: [],
    };
  }

  let defaultLocal = null;
  let namedPart = null;

  if (value.startsWith("{")) {
    namedPart = value;
  } else {
    const commaIndex = value.indexOf(",");
    if (commaIndex === -1) {
      defaultLocal = value.trim();
    } else {
      defaultLocal = value.slice(0, commaIndex).trim();
      namedPart = value.slice(commaIndex + 1).trim();
    }
  }

  const named = [];
  if (namedPart) {
    const inside = namedPart.replace(/^\{/, "").replace(/\}$/, "").trim();
    for (const rawMember of inside.split(",")) {
      let member = rawMember.trim();
      if (!member) continue;

      let memberTypeOnly = false;
      if (member.startsWith("type ")) {
        memberTypeOnly = true;
        member = member.slice(5).trim();
      }

      const aliasMatch = member.match(
        /^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/,
      );

      if (aliasMatch) {
        named.push({
          imported: aliasMatch[1],
          local: aliasMatch[2],
          typeOnly: memberTypeOnly,
        });
      } else {
        named.push({
          imported: member,
          local: member,
          typeOnly: memberTypeOnly,
        });
      }
    }
  }

  return {
    typeOnly,
    defaultLocal,
    namespaceLocal: null,
    named,
  };
}

export function getParsedImport(item) {
  return item.parsed ?? parseLegacyImportClause(item.clause);
}

export function importHasRuntimeBinding(item) {
  if (item.sideEffect) return true;
  const parsed = getParsedImport(item);
  if (parsed.typeOnly) return false;
  if (parsed.defaultLocal || parsed.namespaceLocal) return true;
  return parsed.named.some((member) => !member.typeOnly);
}

export function analyzeImportsLegacy(source) {
  const staticImports = [];
  const dynamicImports = [];
  const errors = [];
  const starts = [...source.matchAll(/^[ \t]*import\b/gm)];

  for (const match of starts) {
    const start = match.index;
    const afterKeyword = start + match[0].length;
    const next = source.slice(afterKeyword).match(/^[ \t]*(.)/)?.[1];
    if (next === "(") continue;

    const rest = source.slice(start);
    const sideEffect = rest.match(/^[ \t]*import[ \t]+(["'])([^"'\r\n]+)\1/);
    if (sideEffect) {
      const end = finishStaticImportEnd(source, start + sideEffect[0].length, start);
      if (end === null) {
        errors.push({
          line: lineFromOffset(source, start),
          message: "Static import uses syntax the legacy parser does not support",
        });
        continue;
      }
      staticImports.push({
        start,
        end,
        line: lineFromOffset(source, start),
        raw: source.slice(start, end),
        specifier: sideEffect[2],
        sideEffect: true,
        typeOnly: false,
        clause: null,
        parsed: emptyParsedImport(),
      });
      continue;
    }

    const from = rest.match(
      /^[ \t]*import[ \t]+(type[ \t]+)?([\s\S]*?)[ \t\r\n]+from[ \t\r\n]+(["'])([^"'\r\n]+)\3/,
    );
    if (from) {
      if (/^[ \t]*import\b/m.test(from[2])) {
        errors.push({
          line: lineFromOffset(source, start),
          message: "Static import cannot be parsed safely by the legacy parser",
        });
        continue;
      }

      const end = finishStaticImportEnd(source, start + from[0].length, start);
      if (end === null) {
        errors.push({
          line: lineFromOffset(source, start),
          message: "Static import uses syntax the legacy parser does not support",
        });
        continue;
      }

      const clause = `${from[1] ?? ""}${from[2]}`.trim();
      staticImports.push({
        start,
        end,
        line: lineFromOffset(source, start),
        raw: source.slice(start, end),
        specifier: from[4],
        sideEffect: false,
        typeOnly: Boolean(from[1]),
        clause,
        parsed: parseLegacyImportClause(clause),
      });
      continue;
    }

    errors.push({
      line: lineFromOffset(source, start),
      message: "Static import cannot be parsed by the legacy parser",
    });
  }

  const dynamicPattern = /\bimport\s*\(\s*(["'])([^"']+)\1\s*\)/g;
  let dynamicMatch;
  while ((dynamicMatch = dynamicPattern.exec(source))) {
    dynamicImports.push({
      specifier: dynamicMatch[2],
      start: dynamicMatch.index,
      line: lineFromOffset(source, dynamicMatch.index),
    });
  }

  return { staticImports, dynamicImports, errors };
}

function scriptKindForFile(ts, filePath) {
  switch (extname(filePath).toLowerCase()) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    case ".mjs":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

function parseTypeScriptStaticImport(ts, node, sourceFile, source) {
  const moduleSpecifier = node.moduleSpecifier;
  if (!ts.isStringLiteralLike(moduleSpecifier)) return null;

  const clause = node.importClause;
  const parsed = emptyParsedImport();
  if (clause) {
    parsed.typeOnly = Boolean(clause.isTypeOnly);
    parsed.defaultLocal = clause.name?.text ?? null;

    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) {
      parsed.namespaceLocal = bindings.name.text;
    } else if (bindings && ts.isNamedImports(bindings)) {
      parsed.named = bindings.elements.map((element) => ({
        imported: (element.propertyName ?? element.name).text,
        local: element.name.text,
        typeOnly: Boolean(element.isTypeOnly),
      }));
    }
  }

  const start = node.getStart(sourceFile);
  const end = node.getEnd();
  return {
    start,
    end,
    line: sourceFile.getLineAndCharacterOfPosition(start).line + 1,
    raw: source.slice(start, end),
    specifier: moduleSpecifier.text,
    sideEffect: !clause,
    typeOnly: parsed.typeOnly,
    clause: null,
    parsed,
  };
}

async function analyzeTypeScriptImports(source, filePath) {
  const { ts } = await loadAstDependencies();
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    scriptKindForFile(ts, filePath),
  );
  const staticImports = [];
  const dynamicImports = [];
  const errors = [];

  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      const item = parseTypeScriptStaticImport(ts, node, sourceFile, source);
      if (item) staticImports.push(item);
    } else if (ts.isImportEqualsDeclaration(node)) {
      const start = node.getStart(sourceFile);
      errors.push({
        line: sourceFile.getLineAndCharacterOfPosition(start).line + 1,
        message: "TypeScript import-equals syntax is not supported by the Platform import contract",
      });
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      const start = node.getStart(sourceFile);
      dynamicImports.push({
        specifier: node.arguments[0].text,
        start,
        line: sourceFile.getLineAndCharacterOfPosition(start).line + 1,
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return { staticImports, dynamicImports, errors };
}

function estreeString(node) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.value === "string") return node.value;
  if (typeof node.raw === "string") {
    const value = node.raw;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      return value.slice(1, -1);
    }
  }
  return null;
}

function estreeName(node) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.name === "string") return node.name;
  if (typeof node.value === "string") return node.value;
  return null;
}

function estreeLine(source, node) {
  const line = node?.loc?.start?.line;
  if (Number.isInteger(line) && line > 0) return line;
  return lineFromOffset(source, Number.isInteger(node?.start) ? node.start : null);
}

function parseEstreeStaticImport(node, source) {
  const specifier = estreeString(node.source);
  if (!specifier) return null;

  const parsed = emptyParsedImport();
  parsed.typeOnly = node.importKind === "type";

  for (const spec of node.specifiers ?? []) {
    if (spec.type === "ImportDefaultSpecifier") {
      parsed.defaultLocal = estreeName(spec.local);
      continue;
    }
    if (spec.type === "ImportNamespaceSpecifier") {
      parsed.namespaceLocal = estreeName(spec.local);
      continue;
    }
    if (spec.type === "ImportSpecifier") {
      const imported = estreeName(spec.imported);
      const local = estreeName(spec.local);
      if (!imported || !local) continue;
      parsed.named.push({
        imported,
        local,
        typeOnly: spec.importKind === "type",
      });
    }
  }

  const start = Number.isInteger(node.start) ? node.start : null;
  const end = Number.isInteger(node.end) ? node.end : null;
  return {
    start,
    end,
    line: estreeLine(source, node),
    raw: start !== null && end !== null ? source.slice(start, end) : null,
    specifier,
    sideEffect: (node.specifiers ?? []).length === 0,
    typeOnly: parsed.typeOnly,
    clause: null,
    parsed,
  };
}

function walkObject(root, visitor) {
  const seen = new WeakSet();

  function walk(value) {
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);

    visitor(value);

    for (const [key, child] of Object.entries(value)) {
      if (key === "loc" || key === "comments" || key === "tokens") continue;
      if (Array.isArray(child)) {
        for (const item of child) walk(item);
      } else {
        walk(child);
      }
    }
  }

  walk(root);
}

async function analyzeAstroImports(source, filePath) {
  const { parseAstro } = await loadAstDependencies();
  const staticImports = [];
  const dynamicImports = [];
  const errors = [];
  let result;

  try {
    result = await Promise.resolve(parseAstro(source, { filename: filePath }));
  } catch (error) {
    return {
      staticImports,
      dynamicImports,
      errors: [
        {
          line: null,
          message: `Astro compiler could not parse file: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
    };
  }

  walkObject(result?.ast ?? result, (node) => {
    if (node.type === "ImportDeclaration") {
      const item = parseEstreeStaticImport(node, source);
      if (item) staticImports.push(item);
      return;
    }

    if (node.type === "ImportExpression") {
      const specifier = estreeString(node.source);
      if (!specifier) return;
      dynamicImports.push({
        specifier,
        start: Number.isInteger(node.start) ? node.start : null,
        line: estreeLine(source, node),
      });
      return;
    }

    if (
      node.type === "CallExpression" &&
      (node.callee?.type === "Import" || node.expression?.type === "Import")
    ) {
      const argument = node.arguments?.[0];
      const specifier = estreeString(argument);
      if (!specifier) return;
      dynamicImports.push({
        specifier,
        start: Number.isInteger(node.start) ? node.start : null,
        line: estreeLine(source, node),
      });
    }
  });

  return { staticImports, dynamicImports, errors };
}

export async function analyzeImportsAst(source, filePath) {
  if (extname(filePath).toLowerCase() === ".astro") {
    return analyzeAstroImports(source, filePath);
  }
  return analyzeTypeScriptImports(source, filePath);
}

function normalizedStatic(item) {
  const parsed = getParsedImport(item);
  return {
    specifier: item.specifier,
    line: item.line ?? null,
    sideEffect: Boolean(item.sideEffect),
    typeOnly: Boolean(parsed.typeOnly),
    defaultLocal: parsed.defaultLocal ?? null,
    namespaceLocal: parsed.namespaceLocal ?? null,
    named: [...(parsed.named ?? [])].map((member) => ({
      imported: member.imported,
      local: member.local,
      typeOnly: Boolean(member.typeOnly),
    })),
    runtimeBinding: importHasRuntimeBinding(item),
  };
}

function normalizedDynamic(item) {
  return {
    specifier: item.specifier,
    line: item.line ?? null,
  };
}

function sortNormalized(items) {
  return [...items].sort((left, right) => {
    const lineDiff = (left.line ?? Number.MAX_SAFE_INTEGER) - (right.line ?? Number.MAX_SAFE_INTEGER);
    if (lineDiff !== 0) return lineDiff;
    return JSON.stringify(left).localeCompare(JSON.stringify(right));
  });
}

export function normalizeImportAnalysis(analysis) {
  return {
    staticImports: sortNormalized(analysis.staticImports.map(normalizedStatic)),
    dynamicImports: sortNormalized(analysis.dynamicImports.map(normalizedDynamic)),
    errors: [...analysis.errors].map((error) => ({
      line: error.line ?? null,
      message: error.message,
    })),
  };
}

function semanticAnalysis(value) {
  return {
    staticImports: value.staticImports.map(({ line, ...item }) => item),
    dynamicImports: value.dynamicImports.map(({ line, ...item }) => item),
    errors: value.errors.map(({ line, ...error }) => error),
  };
}

export function compareImportAnalyses(legacy, ast) {
  const left = normalizeImportAnalysis(legacy);
  const right = normalizeImportAnalysis(ast);

  return {
    equal: JSON.stringify(semanticAnalysis(left)) === JSON.stringify(semanticAnalysis(right)),
    legacy: left,
    ast: right,
  };
}
