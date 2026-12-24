#!/usr/bin/env node
/**
 * Static export for the GitHub Pages interactive demo.
 * Temporarily moves SQLite API routes aside because `output: "export"` cannot include them.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const hiddenDir = path.join(root, "src", ".demo-hidden-api");
const outDir = path.join(root, "out");
const demoOutDir = path.join(root, "out-demo");

function restoreApi() {
  if (fs.existsSync(hiddenDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(hiddenDir, apiDir);
  }
}

function hideApi() {
  restoreApi();
  if (!fs.existsSync(apiDir)) {
    throw new Error("src/app/api is missing; cannot build the demo export");
  }
  if (fs.existsSync(hiddenDir)) {
    fs.rmSync(hiddenDir, { recursive: true, force: true });
  }
  fs.renameSync(apiDir, hiddenDir);
}

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

restoreApi();

let exitCode = 1;
try {
  hideApi();
  rmrf(outDir);
  rmrf(demoOutDir);

  const result = spawnSync("npx", ["next", "build"], {
    stdio: "inherit",
    env: {
      ...process.env,
      DEMO_BUILD: "1",
      NEXT_PUBLIC_DEMO: "1",
      NEXT_PUBLIC_BASE_PATH: process.env.DEMO_BASE_PATH ?? "/family-budget-app",
      DEMO_BASE_PATH: process.env.DEMO_BASE_PATH ?? "/family-budget-app",
    },
  });
  exitCode = result.status ?? 1;
  if (exitCode === 0) {
    if (!fs.existsSync(outDir)) {
      throw new Error("next build did not produce an out/ folder");
    }
    fs.renameSync(outDir, demoOutDir);
    fs.writeFileSync(path.join(demoOutDir, ".nojekyll"), "");
  }
} finally {
  restoreApi();
}

process.exit(exitCode);
