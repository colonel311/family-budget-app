export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO === "1";
}

export function demoBasePath(): string {
  return process.env.NEXT_PUBLIC_BASE_PATH ?? "";
}

/** Prefix a root-relative public URL with the GitHub Pages base path when needed. */
export function withBasePath(path: string): string {
  if (!path.startsWith("/")) return path;
  return `${demoBasePath()}${path}`;
}
