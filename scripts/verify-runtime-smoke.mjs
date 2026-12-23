import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createVerificationReport } from "./verification-report.mjs";
import { platformSmokeCases } from "./verify/smoke-cases.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const options = {
    baseUrl: process.env.INTELCLOUD_SMOKE_BASE_URL || "http://localhost:4321",
    seed: "seed/seed.json",
    timeoutMs: 30_000,
    json: false,
    caseId: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--json") {
      options.json = true;
      continue;
    }
    if (value.startsWith("--base-url=")) {
      options.baseUrl = value.slice("--base-url=".length);
      continue;
    }
    if (value === "--base-url" && argv[index + 1]) {
      options.baseUrl = argv[index + 1];
      index += 1;
      continue;
    }
    if (value.startsWith("--seed=")) {
      options.seed = value.slice("--seed=".length);
      continue;
    }
    if (value === "--seed" && argv[index + 1]) {
      options.seed = argv[index + 1];
      index += 1;
      continue;
    }
    if (value.startsWith("--timeout=")) {
      options.timeoutMs = Number(value.slice("--timeout=".length));
      continue;
    }
    if (value === "--timeout" && argv[index + 1]) {
      options.timeoutMs = Number(argv[index + 1]);
      index += 1;
      continue;
    }
    if (value.startsWith("--case=")) {
      options.caseId = value.slice("--case=".length);
      continue;
    }
    if (value === "--case" && argv[index + 1]) {
      options.caseId = argv[index + 1];
      index += 1;
    }
  }

  if (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error("--timeout must be a positive number of milliseconds");
  }

  const parsed = new URL(options.baseUrl);
  if (!/^https?:$/.test(parsed.protocol)) {
    throw new Error("--base-url must use http or https");
  }
  options.baseUrl = parsed.toString().replace(/\/$/, "");

  return options;
}

function readSeed(seedPath) {
  const absolute = resolve(repoRoot, seedPath);
  return JSON.parse(readFileSync(absolute, "utf8"));
}

function validateFixture(seed, testCase) {
  const fixture = testCase.fixture;
  if (!fixture) return null;

  if (fixture.type === "content") {
    const entries = seed.content?.[fixture.collection];
    if (!Array.isArray(entries)) {
      return `Seed does not define content collection ${fixture.collection}`;
    }
    const entry = entries.find((candidate) => candidate.slug === fixture.slug);
    if (!entry) {
      return `Seed fixture ${fixture.collection}/${fixture.slug} does not exist`;
    }
    if (fixture.status && entry.status !== fixture.status) {
      return `Seed fixture ${fixture.collection}/${fixture.slug} has status ${entry.status ?? "<missing>"}; expected ${fixture.status}`;
    }
    return null;
  }

  if (fixture.type === "taxonomy") {
    const taxonomy = seed.taxonomies?.find(
      (candidate) => candidate.name === fixture.taxonomy,
    );
    if (!taxonomy) {
      return `Seed taxonomy ${fixture.taxonomy} does not exist`;
    }
    const term = taxonomy.terms?.find(
      (candidate) => candidate.slug === fixture.slug,
    );
    if (!term) {
      return `Seed term ${fixture.taxonomy}/${fixture.slug} does not exist`;
    }
    return null;
  }

  return `Unknown fixture type ${fixture.type}`;
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "user-agent": "intelcloud-platform-smoke/1",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function headerIncludes(response, name, expected) {
  const value = response.headers.get(name) ?? "";
  return value.toLowerCase().includes(expected.toLowerCase());
}

function isRedirect(status) {
  return status >= 300 && status < 400;
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(`Invalid smoke verifier arguments: ${error.message}`);
  process.exit(1);
}

const report = createVerificationReport({
  verifier: "platform-runtime-smoke",
  repoRoot,
  json: options.json,
  options: {
    baseUrl: options.baseUrl,
    seed: options.seed,
    timeoutMs: options.timeoutMs,
    caseId: options.caseId,
  },
});

let seed;
try {
  seed = readSeed(options.seed);
} catch (error) {
  report.error(
    "SMOKE-FIXTURE-001",
    `Unable to read smoke seed ${options.seed}: ${error.message}`,
    { file: options.seed },
  );
  report.finish();
  process.exit();
}

const selectedCases = options.caseId
  ? platformSmokeCases.filter((testCase) => testCase.id === options.caseId)
  : [...platformSmokeCases];

if (selectedCases.length === 0) {
  report.error("SMOKE-CONFIG-001", `Unknown smoke case ${options.caseId}`, {
    file: "scripts/verify/smoke-cases.mjs",
  });
  report.finish();
  process.exit();
}

for (const testCase of selectedCases) {
  const fixtureError = validateFixture(seed, testCase);
  if (fixtureError) {
    report.error("SMOKE-FIXTURE-001", `${testCase.id}: ${fixtureError}`, {
      file: "scripts/verify/smoke-cases.mjs",
    });
  }
}

if (report.issues.some((issue) => issue.severity === "error")) {
  report.finish();
  process.exit();
}

try {
  const probe = await fetchWithTimeout(
    new URL("/", `${options.baseUrl}/`).toString(),
    options.timeoutMs,
  );
  await probe.body?.cancel();
} catch (error) {
  report.error(
    "SMOKE-CONNECTION-001",
    `Cannot reach ${options.baseUrl}: ${error.name === "AbortError" ? "request timed out" : error.message}`,
  );
  report.finish();
  process.exit();
}

const results = [];

for (const testCase of selectedCases) {
  const url = new URL(testCase.path, `${options.baseUrl}/`).toString();
  const started = performance.now();
  let response;

  try {
    response = await fetchWithTimeout(url, options.timeoutMs);
  } catch (error) {
    report.error(
      "SMOKE-CONNECTION-001",
      `${testCase.id}: request failed for ${testCase.path}: ${error.name === "AbortError" ? "request timed out" : error.message}`,
    );
    results.push({
      id: testCase.id,
      path: testCase.path,
      status: null,
      durationMs: Math.round(performance.now() - started),
      passed: false,
    });
    continue;
  }

  const body = await response.text();
  let passed = true;

  if (
    isRedirect(response.status) &&
    response.status !== testCase.expect.status
  ) {
    report.error(
      "SMOKE-HTTP-002",
      `${testCase.id}: ${testCase.path} returned redirect ${response.status} to ${response.headers.get("location") ?? "<missing location>"}; expected ${testCase.expect.status}`,
    );
    passed = false;
  } else if (response.status !== testCase.expect.status) {
    report.error(
      "SMOKE-HTTP-001",
      `${testCase.id}: ${testCase.path} returned ${response.status}; expected ${testCase.expect.status}`,
    );
    passed = false;
  }

  if (
    testCase.expect.contentTypeIncludes &&
    !headerIncludes(
      response,
      "content-type",
      testCase.expect.contentTypeIncludes,
    )
  ) {
    report.error(
      "SMOKE-HEADER-001",
      `${testCase.id}: Content-Type ${response.headers.get("content-type") ?? "<missing>"} does not include ${testCase.expect.contentTypeIncludes}`,
    );
    passed = false;
  }

  for (const expected of testCase.expect.bodyIncludes ?? []) {
    if (!body.includes(expected)) {
      report.error(
        "SMOKE-CONTENT-001",
        `${testCase.id}: response body does not contain expected marker ${JSON.stringify(expected)}`,
      );
      passed = false;
    }
  }

  for (const forbidden of testCase.expect.bodyExcludes ?? []) {
    if (body.includes(forbidden)) {
      report.error(
        "SMOKE-CONTENT-002",
        `${testCase.id}: response body contains forbidden marker ${JSON.stringify(forbidden)}`,
      );
      passed = false;
    }
  }

  results.push({
    id: testCase.id,
    path: testCase.path,
    status: response.status,
    durationMs: Math.round(performance.now() - started),
    passed,
  });
}

if (!options.json) {
  for (const result of results) {
    const state = result.passed ? "PASS" : "FAIL";
    const status = result.status ?? "ERR";
    console.log(
      `${state.padEnd(4)}  ${String(status).padEnd(3)}  ${result.id.padEnd(30)} ${result.path}`,
    );
  }
}

report.finish({
  passMessage: `Platform runtime smoke PASS (${results.length}/${results.length} cases)`,
  extra: {
    cases: results,
  },
});
