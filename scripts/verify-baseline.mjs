import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const failures = [];

function pass(message) {
  console.log(`[PASS] ${message}`);
}

function fail(message) {
  failures.push(message);
  console.log(`[FAIL] ${message}`);
}

function info(message) {
  console.log(`[INFO] ${message}`);
}

function readText(relativePath) {
  const absolutePath = resolve(repoRoot, relativePath);
  if (!existsSync(absolutePath)) {
    fail(`${relativePath} không tồn tại`);
    return null;
  }
  if (statSync(absolutePath).size === 0) {
    fail(`${relativePath} đang rỗng`);
    return null;
  }
  pass(relativePath);
  return readFileSync(absolutePath, "utf8");
}

function runFile(command, args) {
  return execFileSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  }).trim();
}

function runPnpm(args) {
  // Khi script được gọi bằng `pnpm verify:baseline`, pnpm cung cấp đường dẫn CLI thật qua npm_execpath.
  // Gọi CLI bằng chính Node hiện tại để tránh phải spawn `pnpm.cmd` trên Windows.
  const pnpmCli = process.env.npm_execpath;
  if (pnpmCli && existsSync(pnpmCli)) {
    return runFile(process.execPath, [pnpmCli, ...args]);
  }
  // Fallback khi chạy trực tiếp: node scripts/verify-baseline.mjs
  if (process.platform === "win32") {
    const cmd = process.env.ComSpec || process.env.COMSPEC || "cmd.exe";
    const command = ["pnpm", ...args].join(" ");
    return runFile(cmd, ["/d", "/s", "/c", command]);
  }
  return runFile("pnpm", args);
}

function extractInstalledMap(project) {
  const sections = [
    project.dependencies ?? {},
    project.devDependencies ?? {},
    project.optionalDependencies ?? {},
  ];

  return new Map(
    sections.flatMap((section) =>
      Object.entries(section).map(([name, value]) => [name, value]),
    ),
  );
}

function installedVersion(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    return value.version ?? value.from ?? value.path ?? "unknown";
  }
  return "unknown";
}
console.log("IntelCloud - EmDash baseline verification");
console.log(`Root: ${repoRoot}\n`);

// -----------------------------------------------------------------------------
// Toolchain
// -----------------------------------------------------------------------------

console.log("Toolchain");
const packageJsonText = readText("package.json");
let packageJson = null;
if (packageJsonText) {
  try {
    packageJson = JSON.parse(packageJsonText);
  } catch (error) {
    fail(`package.json không phải JSON hợp lệ: ${error.message}`);
  }
}
info(`Node ${process.version}`);
let currentPnpmVersion = null;
try {
  currentPnpmVersion = runPnpm(["--version"]);
  info(`pnpm ${currentPnpmVersion}`);
} catch (error) {
  fail(`Không chạy được pnpm --version: ${error.message}`);
}
if (packageJson) {
  const packageManager = packageJson.packageManager;
  if (!packageManager) {
    fail("package.json thiếu packageManager");
  } else {
    const match = /^pnpm@([^+\s]+)/.exec(packageManager);
    if (!match) {
      fail(`packageManager không phải pnpm hợp lệ: ${packageManager}`);
    } else if (currentPnpmVersion && match[1] !== currentPnpmVersion) {
      fail(
        `pnpm hiện tại ${currentPnpmVersion} không khớp packageManager ${match[1]}`,
      );
    } else {
      pass(`packageManager ${packageManager}`);
    }
  }
}

// -----------------------------------------------------------------------------
// Install state
// -----------------------------------------------------------------------------

console.log("\nInstall state");
readText("pnpm-lock.yaml");
if (existsSync(resolve(repoRoot, "node_modules"))) {
  pass("node_modules tồn tại");
} else {
  fail("node_modules không tồn tại; hãy chạy pnpm install trước");
}
// Đây là bộ lõi tối thiểu của baseline EmDash + Astro + Cloudflare. Plugin không nằm trong danh sách bắt buộc.
const corePackages = [
  "emdash",
  "@emdash-cms/cloudflare",
  "astro",
  "@astrojs/cloudflare",
  "wrangler",
];
const declared = new Map();
if (packageJson) {
  for (const sectionName of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
  ]) {
    const section = packageJson[sectionName] ?? {};

    for (const [name, range] of Object.entries(section)) {
      declared.set(name, range);
    }
  }
  for (const name of corePackages) {
    if (!declared.has(name)) {
      fail(`Thiếu dependency lõi của baseline: ${name}`);
    }
  }
}

let installed = new Map();
try {
  const raw = runPnpm(["list", "--depth", "0", "--json"]);
  const parsed = JSON.parse(raw);
  const project = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!project || typeof project !== "object") {
    fail("pnpm list không trả về project hợp lệ");
  } else {
    installed = extractInstalledMap(project);
    const missing = [...declared.keys()].filter((name) => !installed.has(name));
    if (missing.length > 0) {
      for (const name of missing) {
        fail(`Dependency đã khai báo nhưng chưa được cài: ${name}`);
      }
    } else {
      pass(
        `${installed.size}/${declared.size} direct dependencies đã được resolve`,
      );
    }
  }
} catch (error) {
  fail(`Không đọc được dependency tree bằng pnpm list: ${error.message}`);
}

// -----------------------------------------------------------------------------
// Dependency snapshot
// -----------------------------------------------------------------------------

if (installed.size > 0) {
  console.log("\nResolved direct dependencies");
  for (const name of [...declared.keys()].sort()) {
    const range = declared.get(name);
    const version = installed.has(name)
      ? installedVersion(installed.get(name))
      : "MISSING";
    console.log(`  ${name.padEnd(40)} ${version.padEnd(16)} declared ${range}`);
  }
}
// Plugin chỉ được ghi nhận nếu thực sự tồn tại.
// Không plugin nào là requirement của baseline mặc định.
const plugins = [...declared.keys()]
  .filter((name) => name.startsWith("@emdash-cms/plugin-"))
  .sort();
info(
  plugins.length > 0
    ? `EmDash plugins: ${plugins.join(", ")}`
    : "EmDash plugins: none",
);

// -----------------------------------------------------------------------------
// Baseline files
// -----------------------------------------------------------------------------

console.log("\nBaseline files");
readText("astro.config.mjs");
const wranglerText = readText("wrangler.jsonc");
readText("src/live.config.ts");
readText("src/worker.ts");

// -----------------------------------------------------------------------------
// Cloudflare runtime snapshot
// -----------------------------------------------------------------------------

if (wranglerText) {
  console.log("\nCloudflare runtime snapshot");
  const compatibilityDate = /"compatibility_date"\s*:\s*"([^"]+)"/.exec(
    wranglerText,
  )?.[1];
  if (compatibilityDate) {
    pass(`compatibility_date ${compatibilityDate}`);
  } else {
    fail("wrangler.jsonc thiếu compatibility_date");
  }
  const flagsBlock = /"compatibility_flags"\s*:\s*\[([\s\S]*?)\]/.exec(
    wranglerText,
  )?.[1];
  const flags = flagsBlock
    ? [...flagsBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1])
    : [];
  info(`compatibility_flags: ${flags.length ? flags.join(", ") : "none"}`);
  const bindings = [...wranglerText.matchAll(/"binding"\s*:\s*"([^"]+)"/g)].map(
    (match) => match[1],
  );
  info(
    `bindings: ${bindings.length ? [...new Set(bindings)].join(", ") : "none"}`,
  );

  const cronsBlock = /"crons"\s*:\s*\[([\s\S]*?)\]/.exec(wranglerText)?.[1];
  const crons = cronsBlock
    ? [...cronsBlock.matchAll(/"([^"]+)"/g)].map((match) => match[1])
    : [];
  info(`crons: ${crons.length ? crons.join(", ") : "none"}`);
}

// -----------------------------------------------------------------------------
// Result
// -----------------------------------------------------------------------------

console.log("\nResult");
if (failures.length === 0) {
  console.log(
    "PASS - Baseline candidate đủ điều kiện chuyển sang kiểm tra runtime.",
  );
  process.exit(0);
}
console.log(`FAIL - Có ${failures.length} vấn đề cần xử lý:`);
for (const message of failures) {
  console.log(`  - ${message}`);
}
process.exit(1);
