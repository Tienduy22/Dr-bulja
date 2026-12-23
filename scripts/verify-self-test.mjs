import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createVerificationReport } from "./verification-report.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixturesRoot = join(repoRoot, "scripts/verify/fixtures");
const architectureVerifier = join(repoRoot, "scripts/verify-platform-architecture.mjs");
const inventoryVerifier = join(repoRoot, "scripts/verify-platform-inventory.mjs");
const structureVerifier = join(repoRoot, "scripts/verify-structure-contracts.mjs");
const tempRoot = mkdtempSync(join(tmpdir(), "intelcloud-verifier-selftest-"));

function copyBaseline(targetRoot) {
  cpSync(join(repoRoot, "src"), join(targetRoot, "src"), { recursive: true });
  cpSync(join(repoRoot, "tsconfig.json"), join(targetRoot, "tsconfig.json"));
  cpSync(join(repoRoot, "package.json"), join(targetRoot, "package.json"));
}

function copyFixtureOverlay(fixtureRoot, targetRoot) {
  for (const entry of readdirSync(fixtureRoot, { withFileTypes: true })) {
    if (entry.name === "case.json") continue;
    cpSync(join(fixtureRoot, entry.name), join(targetRoot, entry.name), {
      recursive: true,
      force: true,
    });
  }
}

function runVerifier(
  verifier,
  targetRoot,
  { strictImports = false, importParser = "legacy" } = {},
) {
  const script =
    verifier === "inventory"
      ? inventoryVerifier
      : verifier === "structure"
        ? structureVerifier
        : architectureVerifier;
  const args = [script, `--root=${targetRoot}`, "--json"];
  if (strictImports) args.push("--strict-imports");
  if (verifier === "architecture" && importParser === "ast") {
    args.push("--import-parser=ast");
  }

  const result = spawnSync(process.execPath, args, {
    cwd: repoRoot,
    encoding: "utf8",
    shell: false,
  });

  let payload = null;
  try {
    payload = JSON.parse(result.stdout || "{}");
  } catch (error) {
    throw new Error(
      `Verifier ${verifier} did not return JSON. stdout=${JSON.stringify(result.stdout)} stderr=${JSON.stringify(result.stderr)} error=${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return { result, payload };
}

function assertBaselinePass() {
  const targetRoot = join(tempRoot, "baseline");
  copyBaseline(targetRoot);

  const architecture = runVerifier("architecture", targetRoot, {
    strictImports: true,
    importParser: "ast",
  });
  if (architecture.result.status !== 0 || architecture.payload.status !== "pass") {
    throw new Error(
      `Baseline architecture verifier (AST) must PASS before mutation self-tests. Output: ${JSON.stringify(architecture.payload)}`,
    );
  }

  const { result, payload } = runVerifier("inventory", targetRoot);
  if (result.status !== 0 || payload.status !== "pass") {
    throw new Error(
      `Baseline inventory verifier must PASS before mutation self-tests. Output: ${JSON.stringify(payload)}`,
    );
  }

  const structure = runVerifier("structure", targetRoot);
  if (structure.result.status !== 0 || structure.payload.status !== "pass") {
    throw new Error(
      `Baseline structure verifier must PASS before mutation self-tests. Output: ${JSON.stringify(structure.payload)}`,
    );
  }
}

function runFixture(name) {
  const fixtureRoot = join(fixturesRoot, name);
  const definition = JSON.parse(readFileSync(join(fixtureRoot, "case.json"), "utf8"));
  const targetRoot = join(tempRoot, name);
  copyBaseline(targetRoot);
  copyFixtureOverlay(fixtureRoot, targetRoot);

  for (const file of definition.remove ?? []) {
    rmSync(join(targetRoot, file), { recursive: true, force: true });
  }

  const parserModes = definition.verifier === "architecture" ? ["ast"] : ["legacy"];

  for (const importParser of parserModes) {
    const { result, payload } = runVerifier(definition.verifier, targetRoot, {
      strictImports: Boolean(definition.strictImports),
      importParser,
    });

    const ruleIds = new Set((payload.issues ?? []).map((issue) => issue.ruleId));
    if (result.status === 0 || payload.status !== "fail") {
      throw new Error(
        `${name} (${importParser}): verifier unexpectedly passed`,
      );
    }
    if (!ruleIds.has(definition.expectedRule)) {
      throw new Error(
        `${name} (${importParser}): expected ${definition.expectedRule}, got ${[...ruleIds].join(", ") || "<no rule IDs>"}`,
      );
    }
  }

  return { rule: definition.expectedRule, verifier: definition.verifier };
}

function verifyExceptionModel() {
  const targetRoot = join(tempRoot, "exception-model");
  cpSync(join(repoRoot, "package.json"), join(targetRoot, "package.json"));

  const currentPackage = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  const versionMatch = String(currentPackage.version ?? "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!versionMatch) {
    throw new Error("package.json version must use x.y.z for exception self-test");
  }
  const currentVersion = `${versionMatch[1]}.${versionMatch[2]}.${versionMatch[3]}`;

  const active = createVerificationReport({
    verifier: "exception-self-test",
    repoRoot: targetRoot,
    exceptions: [
      {
        rule: "ARCH-LAYER-004",
        file: "src/site/example.ts",
        reason: "self-test",
        allowedThroughVersion: currentVersion,
      },
    ],
  });
  active.error("ARCH-LAYER-004", "self-test violation", {
    file: join(targetRoot, "src/site/example.ts"),
  });
  const activeResult = active.result();
  if (activeResult.status !== "pass" || activeResult.summary.suppressed !== 1) {
    throw new Error("Active deterministic exception did not suppress the expected rule");
  }

  const expiredPackage = { ...currentPackage };
  expiredPackage.version = `${versionMatch[1]}.${versionMatch[2]}.${Number(versionMatch[3]) + 1}`;
  writeFileSync(join(targetRoot, "package.json"), `${JSON.stringify(expiredPackage, null, 2)}\n`);

  const expired = createVerificationReport({
    verifier: "exception-self-test",
    repoRoot: targetRoot,
    exceptions: [
      {
        rule: "ARCH-LAYER-004",
        file: "src/site/example.ts",
        reason: "self-test",
        allowedThroughVersion: currentVersion,
      },
    ],
  });
  expired.error("ARCH-LAYER-004", "self-test violation", {
    file: join(targetRoot, "src/site/example.ts"),
  });
  const expiredResult = expired.result();
  if (
    expiredResult.status !== "fail" ||
    expiredResult.summary.suppressed !== 0 ||
    expiredResult.summary.expiredExceptions !== 1
  ) {
    throw new Error("Expired deterministic exception did not restore the blocking error");
  }
}

function verifyImplementationFreedom() {
  const targetRoot = join(tempRoot, "implementation-freedom");
  copyBaseline(targetRoot);

  const splitPath = join(targetRoot, "src/structure/Split.astro");
  const source = readFileSync(splitPath, "utf8");
  const renamed = source.replaceAll("parseRatio", "normalizeRatio");
  if (renamed === source) {
    throw new Error("Implementation freedom self-test could not find Split helper to rename");
  }
  writeFileSync(splitPath, renamed);

  for (const verifier of ["inventory", "structure"]) {
    const { result, payload } = runVerifier(verifier, targetRoot);
    if (result.status !== 0 || payload.status !== "pass") {
      throw new Error(
        `Implementation-only helper rename must not fail ${verifier} verifier. Output: ${JSON.stringify(payload)}`,
      );
    }
  }
}

try {
  assertBaselinePass();

  const fixtureNames = readdirSync(fixturesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const results = fixtureNames.map((name) => ({
    name,
    ...runFixture(name),
  }));

  verifyExceptionModel();
  verifyImplementationFreedom();

  console.log("\nVerifier self-test PASS");
  for (const item of results) {
    const suffix = item.verifier === "architecture" ? " (AST)" : "";
    console.log(`  - ${item.name}: ${item.rule}${suffix}`);
  }
  console.log("  - exception-model: deterministic release-bounded suppression");
  console.log("  - implementation-freedom: internal helper rename tolerated");
} catch (error) {
  console.error("\nVerifier self-test FAILED");
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}
