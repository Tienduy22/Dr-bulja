import { spawnSync } from "node:child_process";
import { access, constants as fsConstants, readFile, readdir } from "node:fs/promises";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  createVerificationReport,
  parseVerifierArgs,
} from "./verification-report.mjs";

const cli = parseVerifierArgs();
const repoRoot = cli.root
  ? resolve(cli.root)
  : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const changedOnly = process.argv.includes("--changed");
const srcRoot = join(repoRoot, "src");
const report = createVerificationReport({
  verifier: "platform-advisories",
  repoRoot,
  json: cli.json,
  options: { changedOnly },
});

const ROUTE_LINE_NOTICE = 180;
const SCANNED_EXTENSIONS = new Set([".astro", ".ts", ".tsx", ".js", ".jsx", ".mjs"]);

function toPosix(value) {
  return value.split(sep).join("/");
}

function rel(path) {
  return toPosix(relative(repoRoot, path));
}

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
    if (entry.isDirectory()) output.push(...(await walk(path)));
    else if (SCANNED_EXTENSIONS.has(extname(path).toLowerCase())) output.push(path);
  }
  return output;
}

function runGit(args) {
  const result = spawnSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    shell: false,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => toPosix(value));
}

function getChangedFiles() {
  const tracked = runGit(["diff", "--name-only", "--diff-filter=ACMRD", "HEAD", "--"]);
  const untracked = runGit(["ls-files", "--others", "--exclude-standard"]);
  if (!tracked || !untracked) return null;
  return new Set([...tracked, ...untracked]);
}

function lineAt(source, offset) {
  let line = 1;
  for (let index = 0; index < offset && index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) line += 1;
  }
  return line;
}

function findClosingParen(source, openIndex) {
  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    const next = source[index + 1];

    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }

    if (char === "/" && next === "/") {
      lineComment = true;
      index += 1;
      continue;
    }
    if (char === "/" && next === "*") {
      blockComment = true;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      continue;
    }
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  return null;
}

function findLoadListingCalls(source) {
  const calls = [];
  const pattern = /\bloadListing\s*\(/g;
  let match;
  while ((match = pattern.exec(source))) {
    const openIndex = source.indexOf("(", match.index);
    if (openIndex === -1) continue;
    const closeIndex = findClosingParen(source, openIndex);
    if (closeIndex === null) continue;
    calls.push({
      start: match.index,
      line: lineAt(source, match.index),
      text: source.slice(match.index, closeIndex + 1),
    });
    pattern.lastIndex = closeIndex + 1;
  }
  return calls;
}

function hasLimitOption(callText) {
  return /\blimit\s*:/.test(callText);
}

function logicalLineCount(source) {
  return source
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .length;
}

const changedFiles = changedOnly ? getChangedFiles() : null;
if (changedOnly && !changedFiles) {
  report.warn(
    "ADV-CHANGED-001",
    "Git changed-file discovery failed; advisory scan fell back to the full source set.",
  );
}

const roots = [join(srcRoot, "pages"), join(srcRoot, "layouts")];
let files = [];
for (const root of roots) files.push(...(await walk(root)));
files = [...new Set(files)].sort();

if (changedOnly && changedFiles) {
  files = files.filter((file) => changedFiles.has(rel(file)));
}

for (const file of files) {
  const source = await readFile(file, "utf8");
  const fileName = rel(file);

  for (const call of findLoadListingCalls(source)) {
    if (hasLimitOption(call.text)) continue;
    report.warn(
      "ADV-LISTING-001",
      "loadListing() has no explicit limit. Confirm that loading the full collection is intentional.",
      { file, line: call.line },
    );
  }

  if (fileName.startsWith("src/pages/") && logicalLineCount(source) > ROUTE_LINE_NOTICE) {
    report.warn(
      "ADV-ROUTE-SIZE-001",
      `Route has more than ${ROUTE_LINE_NOTICE} non-empty lines. Review whether repeated I/O or preparation logic now has a proven shared owner.`,
      { file, line: 1 },
    );
  }
}

const payload = report.finish({
  passMessage: `Platform advisory scan PASS (${files.length} files scanned; warnings do not block)`,
  extra: {
    scannedFiles: files.map(rel),
    changedOnly,
  },
});

if (!cli.json && payload.summary.warnings === 0) {
  console.log("No advisory findings.");
}
