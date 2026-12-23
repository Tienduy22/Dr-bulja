import { spawnSync } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quick = process.argv.includes("--quick");
const strictImports = process.argv.includes("--strict-imports");
const selfTest = process.argv.includes("--self-test");
const importParserArg = process.argv.find((arg) => arg.startsWith("--import-parser="));
const importParser = importParserArg?.slice("--import-parser=".length) || "ast";
if (!new Set(["legacy", "ast"]).has(importParser)) {
  console.error(`Unsupported import parser: ${importParser}. Use legacy or ast.`);
  process.exit(2);
}
const node = process.execPath;

function assertFile(path) {
  try {
    accessSync(path, constants.F_OK);
  } catch {
    console.error(`Required verifier is missing: ${path}`);
    process.exit(1);
  }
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

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function runPnpm(label, args) {
  if (process.platform === "win32") {
    const unsafe = args.find((arg) => !/^[A-Za-z0-9_:./=+-]+$/.test(arg));

    if (unsafe) {
      console.error(`Unsafe pnpm argument rejected by verifier: ${unsafe}`);
      process.exit(1);
    }

    const commandProcessor =
      process.env.ComSpec || process.env.COMSPEC || "cmd.exe";

    run(label, commandProcessor, ["/d", "/s", "/c", `pnpm ${args.join(" ")}`]);
    return;
  }

  run(label, "pnpm", args);
}

const inventory = join(repoRoot, "scripts/verify-platform-inventory.mjs");
const architecture = join(repoRoot, "scripts/verify-platform-architecture.mjs");
const structure = join(repoRoot, "scripts/verify-structure-contracts.mjs");
const i18nTopology = join(repoRoot, "scripts/verify-i18n-topology.mjs");
const verifierSelfTest = join(repoRoot, "scripts/verify-self-test.mjs");

assertFile(inventory);
assertFile(structure);
assertFile(i18nTopology);
assertFile(architecture);
if (selfTest) assertFile(verifierSelfTest);

if (selfTest) {
  run("Verifier self-test", node, [verifierSelfTest]);
}

run("Platform inventory", node, [inventory]);
run("I18n topology", node, [i18nTopology]);
run("Structure contracts", node, [structure]);
run("Platform architecture", node, [
  architecture,
  ...(strictImports ? ["--strict-imports"] : []),
  ...(importParser === "ast" ? ["--import-parser=ast"] : []),
]);

runPnpm("Seed validation", ["seed:validate"]);
runPnpm("Typecheck", ["typecheck"]);

if (!quick) {
  runPnpm("Build", ["build"]);
}

console.log(
  `\nPlatform verification PASS` +
    `${quick ? " (quick)" : ""}` +
    `${strictImports ? " (strict imports)" : ""}` +
    `${selfTest ? " (self-test)" : ""}` +
    `${importParser === "ast" ? " (AST imports)" : ""}`,
);
