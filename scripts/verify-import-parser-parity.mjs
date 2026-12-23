import { access, constants as fsConstants, readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  analyzeImportsAst,
  analyzeImportsLegacy,
  compareImportAnalyses,
} from "./import-analysis.mjs";
import {
  createVerificationReport,
  parseVerifierArgs,
} from "./verification-report.mjs";

const cli = parseVerifierArgs();
const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = cli.root ? resolve(cli.root) : defaultRepoRoot;
const srcRoot = join(repoRoot, "src");
const report = createVerificationReport({
  verifier: "import-parser-parity",
  repoRoot,
  json: cli.json,
});
const codeExtensions = [".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"];

const toPosix = (value) => value.split(sep).join("/");
const rel = (value) => toPosix(relative(repoRoot, value));

async function exists(path) {
  try {
    await access(path, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function walk(dir) {
  if (!(await exists(dir))) return [];
  const output = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      output.push(...(await walk(path)));
    } else if (codeExtensions.some((extension) => path.endsWith(extension))) {
      output.push(path);
    }
  }
  return output;
}

function summarize(value) {
  const json = JSON.stringify(value);
  return json.length > 900 ? `${json.slice(0, 900)}...` : json;
}

async function verifyFile(path) {
  const source = await readFile(path, "utf8");
  const legacy = analyzeImportsLegacy(source);
  const ast = await analyzeImportsAst(source, path);

  if (legacy.errors.length > 0) {
    for (const error of legacy.errors) {
      report.error("ARCH-PARSER-001", error.message, {
        file: path,
        line: error.line ?? undefined,
      });
    }
    return;
  }

  if (ast.errors.length > 0) {
    for (const error of ast.errors) {
      report.error("ARCH-PARSER-002", error.message, {
        file: path,
        line: error.line ?? undefined,
      });
    }
    return;
  }

  const comparison = compareImportAnalyses(legacy, ast);
  if (!comparison.equal) {
    report.error(
      "ARCH-PARSER-003",
      `Import parser mismatch. legacy=${summarize(comparison.legacy)} ast=${summarize(comparison.ast)}`,
      { file: path },
    );
  }
}

const files = (await walk(srcRoot)).sort();
for (const path of files) await verifyFile(path);

report.finish({
  passMessage: `Import parser parity PASS (${files.length} files)`,
  extra: { filesChecked: files.length },
});
