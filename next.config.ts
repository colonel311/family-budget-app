import type { NextConfig } from "next";

const isDemo = process.env.DEMO_BUILD === "1";
const demoBasePath =
  process.env.DEMO_BASE_PATH ?? (isDemo ? "/family-budget-app" : "");

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  ...(isDemo
    ? {
        output: "export" as const,
        trailingSlash: true,
        images: { unoptimized: true },
        ...(demoBasePath ? { basePath: demoBasePath } : {}),
      }
    : {}),
};

export default nextConfig;
