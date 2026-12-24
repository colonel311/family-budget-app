#!/usr/bin/env node
/**
 * Scan source files for off-scale Tailwind spacing classes.
 *
 * PR 1 default paths: ["src/components/ui"]
 * PR 2 adds the shell, dashboards, and dashboard components listed below.
 * PR 3 adds transactions, import, and loans. PR 4 will add settings.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Paths migrated onto the design system. Later PRs append remaining pages. */
export const DEFAULT_SCAN_PATHS = [
  "src/components/ui",
  "src/app/layout.tsx",
  "src/app/page.tsx",
  "src/app/ytd/page.tsx",
  "src/components/Nav.tsx",
  "src/components/Drawer.tsx",
  "src/components/HealthBadge.tsx",
  "src/components/ProgressRow.tsx",
  "src/components/SankeyDiagram.tsx",
  "src/components/SuggestedFixedExpensesPanel.tsx",
  "src/app/transactions/page.tsx",
  "src/app/import/page.tsx",
  "src/app/loans/page.tsx",
  "src/components/import",
  "src/components/loans",
];

/** 4px base / 8px major rhythm. `0` is allowed as a reset. */
export const ALLOWED_SPACING_STEPS = new Set([
  "0",
  "1",
  "2",
  "3",
  "4",
  "6",
  "8",
  "12",
]);

const SCAN_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".css", ".mjs"]);

const SPACING_UTILITY =
  /^-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(.+)$/;

function stripVariants(token) {
  const parts = token.split(":");
  let utility = parts[parts.length - 1] ?? token;
  if (utility.startsWith("!")) utility = utility.slice(1);
  return utility;
}

export function classifySpacingClass(rawToken) {
  const token = rawToken.trim();
  if (!token) return null;

  const utility = stripVariants(token);
  const match = utility.match(SPACING_UTILITY);
  if (!match) return null;

  const value = match[1];

  if (value === "auto") {
    return utility.startsWith("-") || utility.startsWith("m")
      ? null
      : { className: token, reason: "auto is only valid on margin utilities" };
  }

  if (value.startsWith("[") && value.endsWith("]")) {
    return {
      className: token,
      reason: "arbitrary spacing values are banned; use the 4px scale",
    };
  }

  if (value.includes(".")) {
    return {
      className: token,
      reason: "half-step spacing is banned; use 4, 8, 12, 16, 24, 32, or 48px",
    };
  }

  if (value === "px") {
    return {
      className: token,
      reason: "1px spacing is off-scale; use the 4px rhythm",
    };
  }

  if (!ALLOWED_SPACING_STEPS.has(value)) {
    return {
      className: token,
      reason: `off-scale spacing "${value}"; allowed Tailwind steps are 1, 2, 3, 4, 6, 8, 12`,
    };
  }

  return null;
}

export function findBannedSpacingInSource(source, filePath = "<source>") {
  const hits = [];
  const lines = source.split(/\r?\n/);

  lines.forEach((line, index) => {
    const tokens = line.split(/[^A-Za-z0-9_:[\]!./%-]+/).filter(Boolean);
    for (const token of tokens) {
      const violation = classifySpacingClass(token);
      if (violation) {
        hits.push({
          filePath,
          line: index + 1,
          className: violation.className,
          reason: violation.reason,
        });
      }
    }
  });

  return hits;
}

function walk(targetPath, files = []) {
  if (!fs.existsSync(targetPath)) return files;
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    if (SCAN_EXTENSIONS.has(path.extname(targetPath))) files.push(targetPath);
    return files;
  }

  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next") continue;
    walk(path.join(targetPath, entry.name), files);
  }
  return files;
}

export function scanPaths(targetPaths = DEFAULT_SCAN_PATHS, cwd = process.cwd()) {
  const hits = [];
  for (const target of targetPaths) {
    const absolute = path.resolve(cwd, target);
    for (const filePath of walk(absolute)) {
      const source = fs.readFileSync(filePath, "utf8");
      const relative = path.relative(cwd, filePath) || filePath;
      hits.push(...findBannedSpacingInSource(source, relative));
    }
  }
  return hits;
}

function isDirectRun() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (isDirectRun()) {
  const hits = scanPaths(DEFAULT_SCAN_PATHS);
  if (hits.length > 0) {
    console.error("Banned spacing classes found:\n");
    for (const hit of hits) {
      console.error(
        `  ${hit.filePath}:${hit.line}  ${hit.className}  (${hit.reason})`
      );
    }
    console.error(`\n${hits.length} violation(s). See docs/design-spec.md.`);
    process.exit(1);
  }

  console.log(
    `check:design passed — no banned spacing in ${DEFAULT_SCAN_PATHS.join(", ")}`
  );
}
