import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

import { getVerificationRule } from "./verification-rules.mjs";

const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

function toPosix(value) {
  return value.split(sep).join("/");
}

function parseSemver(value) {
  const match = String(value ?? "").match(SEMVER_PATTERN);
  if (!match) return null;
  return match.slice(1, 4).map(Number);
}

function compareSemver(a, b) {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (!left || !right) return null;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] < right[index]) return -1;
    if (left[index] > right[index]) return 1;
  }
  return 0;
}

function readPackageVersion(repoRoot) {
  try {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : null;
  } catch {
    return null;
  }
}

function normalizeFile(repoRoot, file) {
  if (!file) return null;
  const root = resolve(repoRoot);
  const absolute = isAbsolute(file) ? resolve(file) : resolve(root, file);
  if (absolute === root || absolute.startsWith(`${root}${sep}`)) {
    return toPosix(relative(root, absolute));
  }
  return toPosix(file);
}

function exceptionMatches(exception, issue) {
  if (exception.rule !== issue.ruleId) return false;
  if (exception.file && exception.file !== issue.file) return false;
  return true;
}

function validateExceptions(exceptions) {
  const issues = [];
  for (const [index, exception] of exceptions.entries()) {
    if (!exception || typeof exception !== "object") {
      issues.push(`verificationExceptions[${index}] must be an object`);
      continue;
    }
    if (!exception.rule || typeof exception.rule !== "string") {
      issues.push(`verificationExceptions[${index}] must define rule`);
    }
    if (!exception.reason || typeof exception.reason !== "string") {
      issues.push(`verificationExceptions[${index}] must define reason`);
    }
    if (
      exception.allowedThroughVersion &&
      !parseSemver(exception.allowedThroughVersion)
    ) {
      issues.push(
        `verificationExceptions[${index}].allowedThroughVersion must be x.y.z`,
      );
    }
  }
  return issues;
}

export function parseVerifierArgs(argv = process.argv.slice(2)) {
  const options = {
    json: false,
    root: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--json") {
      options.json = true;
      continue;
    }
    if (value.startsWith("--root=")) {
      options.root = value.slice("--root=".length);
      continue;
    }
    if (value === "--root" && argv[index + 1]) {
      options.root = argv[index + 1];
      index += 1;
    }
  }

  return options;
}

export function createVerificationReport({
  verifier,
  repoRoot,
  json = false,
  exceptions = [],
  options = {},
}) {
  const normalizedRoot = resolve(repoRoot);
  const packageVersion = readPackageVersion(normalizedRoot);
  const issues = [];
  const suppressed = [];
  const expiredExceptions = [];

  for (const message of validateExceptions(exceptions)) {
    issues.push({
      ruleId: "VERIFY-CONFIG-001",
      severity: "error",
      file: "scripts/platform-architecture.config.mjs",
      line: null,
      message,
      title: getVerificationRule("VERIFY-CONFIG-001")?.title ?? null,
      hint: getVerificationRule("VERIFY-CONFIG-001")?.hint ?? null,
      doc: getVerificationRule("VERIFY-CONFIG-001")?.doc ?? null,
      suppressed: false,
    });
  }

  function add(severity, ruleId, message, meta = {}) {
    const rule = getVerificationRule(ruleId);
    const issue = {
      ruleId,
      severity,
      file: normalizeFile(normalizedRoot, meta.file),
      line: Number.isInteger(meta.line) && meta.line > 0 ? meta.line : null,
      message,
      title: meta.title ?? rule?.title ?? null,
      hint: meta.hint ?? rule?.hint ?? null,
      doc: meta.doc ?? rule?.doc ?? null,
      suppressed: false,
    };

    const exception = exceptions.find((candidate) => exceptionMatches(candidate, issue));
    if (exception) {
      let valid = true;
      if (exception.allowedThroughVersion) {
        const comparison = compareSemver(
          packageVersion,
          exception.allowedThroughVersion,
        );
        valid = comparison !== null && comparison <= 0;
      }

      if (valid) {
        issue.suppressed = true;
        issue.exception = {
          reason: exception.reason,
          issue: exception.issue ?? null,
          allowedThroughVersion: exception.allowedThroughVersion ?? null,
        };
        suppressed.push(issue);
        return;
      }

      expiredExceptions.push({
        ruleId,
        file: issue.file,
        reason: exception.reason,
        allowedThroughVersion: exception.allowedThroughVersion ?? null,
      });
    }

    issues.push(issue);
  }

  function error(ruleId, message, meta = {}) {
    add("error", ruleId, message, meta);
  }

  function warn(ruleId, message, meta = {}) {
    add("warning", ruleId, message, meta);
  }

  function result(extra = {}) {
    const errors = issues.filter((issue) => issue.severity === "error");
    const warnings = issues.filter((issue) => issue.severity === "warning");
    return {
      schemaVersion: 1,
      verifier,
      status: errors.length > 0 ? "fail" : "pass",
      repoRoot: normalizedRoot,
      packageVersion,
      options,
      summary: {
        errors: errors.length,
        warnings: warnings.length,
        suppressed: suppressed.length,
        expiredExceptions: expiredExceptions.length,
      },
      issues,
      suppressed,
      expiredExceptions,
      ...extra,
    };
  }

  function printHuman(payload, passMessage) {
    const warnings = payload.issues.filter((issue) => issue.severity === "warning");
    const errors = payload.issues.filter((issue) => issue.severity === "error");

    if (suppressed.length > 0) {
      console.log("\nVerification exceptions applied:");
      for (const issue of suppressed) {
        const location = issue.file
          ? `${issue.file}${issue.line ? `:${issue.line}` : ""}`
          : "<repository>";
        console.log(
          `  - [${issue.ruleId}] ${location}: ${issue.message} -- ${issue.exception.reason}`,
        );
      }
    }

    if (expiredExceptions.length > 0) {
      console.log("\nExpired verification exceptions (no longer suppressing):");
      for (const exception of expiredExceptions) {
        console.log(
          `  - [${exception.ruleId}] ${exception.file ?? "<repository>"} allowed through ${exception.allowedThroughVersion ?? "<unspecified>"}`,
        );
      }
    }

    if (warnings.length > 0) {
      console.log("\nVerification notices:");
      for (const issue of warnings) {
        const location = issue.file
          ? `${issue.file}${issue.line ? `:${issue.line}` : ""}: `
          : "";
        console.log(`  - [${issue.ruleId}] ${location}${issue.message}`);
        if (issue.hint) console.log(`      Fix: ${issue.hint}`);
        if (issue.doc) console.log(`      Contract: ${issue.doc}`);
      }
    }

    if (errors.length > 0) {
      console.error(`\n${verifier} verification FAILED:`);
      for (const issue of errors) {
        const location = issue.file
          ? `${issue.file}${issue.line ? `:${issue.line}` : ""}: `
          : "";
        console.error(`  - [${issue.ruleId}] ${location}${issue.message}`);
        if (issue.hint) console.error(`      Fix: ${issue.hint}`);
        if (issue.doc) console.error(`      Contract: ${issue.doc}`);
      }
      return;
    }

    console.log(`\n${passMessage ?? `${verifier} verification PASS`}`);
  }

  function finish({ passMessage = null, extra = {} } = {}) {
    const payload = result(extra);
    if (json) {
      console.log(JSON.stringify(payload, null, 2));
    } else {
      printHuman(payload, passMessage);
    }
    if (payload.status === "fail") process.exitCode = 1;
    return payload;
  }

  return {
    error,
    warn,
    finish,
    result,
    get issues() {
      return [...issues];
    },
  };
}
