// Cross-platform test runner: finds every *.test.ts under src and hands them to
// node's test runner with the tsx loader. Avoids the shell-only `$(find ...)`
// glob so `npm test` works the same on Windows, macOS, and Linux CI.
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(import.meta.url), "../..");

function findTests(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...findTests(full));
    else if (name.endsWith(".test.ts")) found.push(full);
  }
  return found;
}

const files = findTests(join(root, "src")).sort();
if (files.length === 0) {
  console.error("No *.test.ts files found under src.");
  process.exit(1);
}

const result = spawnSync(process.execPath, ["--import", "tsx", "--test", ...files], {
  cwd: root,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
