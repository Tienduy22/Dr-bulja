// Backward-compatible foundation gate retained for one migration window.
// Canonical Platform inventory and structure API/default contracts are now separate.
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const node = process.execPath;
const scripts = [
  join(repoRoot, "scripts/verify-platform-inventory.mjs"),
  join(repoRoot, "scripts/verify-structure-contracts.mjs"),
];

for (const script of scripts) {
  const result = spawnSync(node, [script], {
    cwd: repoRoot,
    stdio: "inherit",
    shell: false,
  });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log("\nPresentation foundation verification PASS");
