import { spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const node = process.execPath;

function assertFile(path) {
  try {
    accessSync(path, constants.F_OK);
  } catch {
    console.error(`Required verifier is missing: ${path}`);
    process.exit(1);
  }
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
    .map((value) => value.trim().replaceAll("\\", "/"))
    .filter(Boolean);
}

function changedFiles() {
  const tracked = runGit(["diff", "--name-only", "--diff-filter=ACMRD", "HEAD", "--"]);
  const untracked = runGit(["ls-files", "--others", "--exclude-standard"]);
  if (!tracked || !untracked) {
    console.error("Unable to read changed files from Git. Run this command inside a repository with a valid HEAD commit.");
    process.exit(2);
  }
  return [...new Set([...tracked, ...untracked])].sort();
}

function run(label, command, args) {
  console.log(`\n==> ${label}`);
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: false,
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function runPnpm(label, args) {
  if (process.platform === "win32") {
    const unsafe = args.find((arg) => !/^[A-Za-z0-9_:./=+-]+$/.test(arg));
    if (unsafe) {
      console.error(`Unsafe pnpm argument rejected by changed verifier: ${unsafe}`);
      process.exit(1);
    }
    const commandProcessor = process.env.ComSpec || process.env.COMSPEC || "cmd.exe";
    run(label, commandProcessor, ["/d", "/s", "/c", `pnpm ${args.join(" ")}`]);
    return;
  }
  run(label, "pnpm", args);
}

function any(files, predicates) {
  return files.some((file) => predicates.some((predicate) => predicate(file)));
}

const files = changedFiles();
console.log("FAST CHECK - not a release gate");

if (files.length === 0) {
  console.log("\nNo changed or untracked files. Fast changed verification PASS.");
  process.exit(0);
}

console.log(`\nChanged files (${files.length}):`);
for (const file of files.slice(0, 30)) console.log(`  - ${file}`);
if (files.length > 30) console.log(`  - ... ${files.length - 30} more`);

const architecture = join(repoRoot, "scripts/verify-platform-architecture.mjs");
const inventory = join(repoRoot, "scripts/verify-platform-inventory.mjs");
const structure = join(repoRoot, "scripts/verify-structure-contracts.mjs");
const advisories = join(repoRoot, "scripts/verify-advisories.mjs");
for (const file of [architecture, inventory, structure, advisories]) assertFile(file);

const architectureRelevant = any(files, [
  (file) => file.startsWith("src/"),
  (file) => file === "tsconfig.json",
  (file) => file === "package.json",
  (file) => file.startsWith("scripts/"),
]);
const inventoryRelevant = any(files, [
  (file) => file.startsWith("src/structure/"),
  (file) => file.startsWith("src/components/"),
  (file) => file.startsWith("src/styles/"),
  (file) => file === "package.json",
  (file) => file.includes("verify-platform-inventory.mjs"),
  (file) => file.includes("verify-presentation-foundation.mjs"),
]);
const structureRelevant = any(files, [
  (file) => file.startsWith("src/structure/"),
  (file) => file.includes("verify-structure-contracts.mjs"),
  (file) => file.includes("verification-rules.mjs"),
]);
const seedRelevant = files.includes("seed/seed.json");
const advisoryRelevant = files.some(
  (file) => file.startsWith("src/pages/") || file.startsWith("src/layouts/"),
);

if (architectureRelevant) {
  run("Architecture (full graph, AST)", node, [architecture, "--strict-imports"]);
} else {
  console.log("\n==> Architecture\nSkipped: no architecture-relevant files changed.");
}

if (inventoryRelevant) {
  run("Platform inventory", node, [inventory]);
} else {
  console.log("\n==> Platform inventory\nSkipped: canonical inventory surfaces unchanged.");
}

if (structureRelevant) {
  run("Structure contracts", node, [structure]);
} else {
  console.log("\n==> Structure contracts\nSkipped: structure surfaces unchanged.");
}

if (seedRelevant) {
  runPnpm("Seed validation", ["seed:validate"]);
}

if (advisoryRelevant) {
  run("Advisories for changed routes/layouts", node, [advisories, "--changed"]);
}

console.log("\nFast changed verification PASS - run verify:platform:strict before merge/release.");
