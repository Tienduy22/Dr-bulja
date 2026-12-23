import fs from "node:fs";
import path from "node:path";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

import { verificationExceptions } from "./platform-architecture.config.mjs";
import { createVerificationReport, parseVerifierArgs } from "./verification-report.mjs";

const cli = parseVerifierArgs();
const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = cli.root ? resolve(cli.root) : defaultRoot;
const report = createVerificationReport({
  verifier: "structure-contracts",
  repoRoot: root,
  json: cli.json,
  exceptions: verificationExceptions,
});

const structureDir = path.join(root, "src/structure");

const expectedDefaults = Object.freeze({
  "Breakout.astro": { width: "wide" },
  "Cluster.astro": { as: "div", gap: "sm", align: "center", justify: "start" },
  "Columns.astro": { as: "div", columns: 2, gap: "md" },
  "Container.astro": { width: "wide" },
  "Grid.astro": { as: "div", columns: 3, gap: "md", align: "stretch" },
  "Masonry.astro": { as: "div", columns: 3, gap: "md" },
  "Mosaic.astro": { as: "div", gap: "md" },
  "MosaicItem.astro": { as: "div", span: 12, spanNarrow: 12, spanCompact: 12 },
  "Overlay.astro": {},
  "Rail.astro": {
    side: "end",
    width: "md",
    gap: "lg",
    align: "stretch",
    collapse: "stack",
  },
  "Scroller.astro": { as: "div", gap: "sm", snap: "start" },
  "Section.astro": { as: "section", space: "md" },
  "Split.astro": { ratio: "1:1", gap: "lg", align: "stretch", collapse: "stack" },
  "Stack.astro": { as: "div", gap: "md", align: "stretch" },
  "Sticky.astro": {},
});

const requiredProps = Object.freeze({
  "Grid.astro": ["as", "columns", "gap", "align"],
  "Rail.astro": ["side", "width", "gap", "align", "collapse"],
  "MosaicItem.astro": ["span", "spanNarrow", "spanCompact"],
  "Split.astro": ["ratio", "gap", "align", "collapse"],
});

const forbiddenProps = Object.freeze({
  "Grid.astro": ["span"],
  "Rail.astro": ["mainWidth", "startWidth", "endWidth"],
  "MosaicItem.astro": ["spanMd", "spanSm"],
});

function assert(condition, message, meta = {}) {
  if (!condition) {
    report.error(meta.ruleId ?? "STRUCT-API-001", message, {
      file: meta.file,
      line: meta.line,
      hint: meta.hint,
      doc: meta.doc,
    });
  }
}

function extractFrontmatter(source) {
  const normalized = source.replace(/^\uFEFF/, "");
  const match = normalized.match(/^\s*---\s*\r?\n([\s\S]*?)\r?\n---(?:\s*\r?\n|\s*$)/);
  return match?.[1] ?? null;
}

function literalValue(node) {
  if (!node) return { supported: false, value: undefined };
  if (ts.isStringLiteralLike(node)) return { supported: true, value: node.text };
  if (ts.isNumericLiteral(node)) return { supported: true, value: Number(node.text) };
  if (node.kind === ts.SyntaxKind.TrueKeyword) return { supported: true, value: true };
  if (node.kind === ts.SyntaxKind.FalseKeyword) return { supported: true, value: false };
  return { supported: false, value: undefined };
}

function propName(node) {
  if (!node) return null;
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) {
    return String(node.text);
  }
  return null;
}

function isAstroProps(node) {
  return (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Astro" &&
    node.name.text === "props"
  );
}

function analyzeFrontmatter(frontmatter, file) {
  const sourceFile = ts.createSourceFile(
    `${file}.ts`,
    frontmatter,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );

  const defaults = new Map();
  const props = new Set();
  let hasRestBinding = false;
  let foundAstroProps = false;

  for (const statement of sourceFile.statements) {
    if (ts.isInterfaceDeclaration(statement) && statement.name.text === "Props") {
      for (const member of statement.members) {
        if (!ts.isPropertySignature(member)) continue;
        const name = propName(member.name);
        if (name) props.add(name);
      }
    }

    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!declaration.initializer || !isAstroProps(declaration.initializer)) continue;
      if (!ts.isObjectBindingPattern(declaration.name)) continue;

      foundAstroProps = true;
      for (const element of declaration.name.elements) {
        if (element.dotDotDotToken) {
          if (ts.isIdentifier(element.name) && element.name.text === "rest") {
            hasRestBinding = true;
          }
          continue;
        }

        const exposedName = element.propertyName
          ? propName(element.propertyName)
          : ts.isIdentifier(element.name)
            ? element.name.text
            : null;
        if (!exposedName || !element.initializer) continue;

        const literal = literalValue(element.initializer);
        if (literal.supported) defaults.set(exposedName, literal.value);
      }
    }
  }

  return { defaults, props, hasRestBinding, foundAstroProps };
}

async function analyzeStructureFile(fileName) {
  const file = path.join(structureDir, fileName);
  if (!fs.existsSync(file)) {
    report.error("STRUCT-PARSE-001", `Missing structure component: src/structure/${fileName}`, {
      file,
    });
    return null;
  }

  const source = fs.readFileSync(file, "utf8");
  const frontmatter = extractFrontmatter(source);
  if (frontmatter === null) {
    report.error("STRUCT-PARSE-001", `${fileName} must expose a normal Astro component frontmatter block`, {
      file,
    });
    return null;
  }

  return {
    file,
    fileName,
    source,
    ...analyzeFrontmatter(frontmatter, file),
  };
}

for (const [fileName, defaults] of Object.entries(expectedDefaults)) {
  const analysis = await analyzeStructureFile(fileName);
  if (!analysis) continue;

  assert(
    analysis.foundAstroProps,
    `${fileName} must read component props from Astro.props`,
    { ruleId: "STRUCT-API-001", file: analysis.file },
  );

  for (const [name, expected] of Object.entries(defaults)) {
    assert(
      analysis.defaults.has(name),
      `${fileName} must declare a stable default for prop ${name}`,
      { ruleId: "STRUCT-API-001", file: analysis.file },
    );
    if (analysis.defaults.has(name)) {
      const actual = analysis.defaults.get(name);
      assert(
        Object.is(actual, expected),
        `${fileName} default ${name} must be ${JSON.stringify(expected)}; found ${JSON.stringify(actual)}`,
        { ruleId: "STRUCT-API-001", file: analysis.file },
      );
    }
  }

  for (const name of requiredProps[fileName] ?? []) {
    assert(
      analysis.props.has(name),
      `${fileName} Props must expose ${name}`,
      { ruleId: "STRUCT-API-001", file: analysis.file },
    );
  }

  for (const name of forbiddenProps[fileName] ?? []) {
    assert(
      !analysis.props.has(name),
      `${fileName} Props must not expose retired/incompatible prop ${name}`,
      { ruleId: "STRUCT-API-001", file: analysis.file },
    );
  }

  assert(
    analysis.hasRestBinding,
    `${fileName} must preserve remaining HTML attributes from Astro.props`,
    { ruleId: "STRUCT-ATTR-001", file: analysis.file },
  );

  assert(
    analysis.source.includes("{...rest}"),
    `${fileName} must forward remaining HTML attributes to its public rendered element`,
    { ruleId: "STRUCT-ATTR-001", file: analysis.file },
  );
}

report.finish({
  passMessage: `Structure contract verification PASS (${Object.keys(expectedDefaults).length} primitives)`,
  extra: { structurePrimitives: Object.keys(expectedDefaults).length },
});
