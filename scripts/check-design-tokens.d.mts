export const DEFAULT_SCAN_PATHS: readonly string[];
export const ALLOWED_SPACING_STEPS: Set<string>;

export type BannedSpacingHit = {
  filePath: string;
  line: number;
  className: string;
  reason: string;
};

export function classifySpacingClass(
  rawToken: string
): { className: string; reason: string } | null;

export function findBannedSpacingInSource(
  source: string,
  filePath?: string
): BannedSpacingHit[];

export function scanPaths(
  targetPaths?: string[],
  cwd?: string
): BannedSpacingHit[];
