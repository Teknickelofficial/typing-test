import type { NextConfig } from "next";

/**
 * GitHub Pages only serves static files, so a Pages build (`GITHUB_PAGES=1`)
 * switches Next.js to a static export served from /<repo>/ (default
 * /typing-test). Regular builds (local dev, Vercel, Node hosts) keep the
 * server features, including the `POST /api/extract` article reader.
 */
const isGitHubPages = process.env.GITHUB_PAGES === "1";

function normalizeBasePath(value: string): string {
  const trimmed = value.replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
}

const basePath = isGitHubPages
  ? normalizeBasePath(process.env.GITHUB_PAGES_BASE_PATH ?? "/typing-test")
  : "";

const nextConfig: NextConfig = {
  ...(isGitHubPages
    ? {
        output: "export" as const,
        cacheComponents: false,
        partialPrefetching: false,
        basePath,
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {
        cacheComponents: true,
        partialPrefetching: true,
        // `route.server.ts` is the server-only article extractor. The static
        // Pages build uses the default extensions, so that route is left out
        // of the export while regular builds still serve /api/extract.
        pageExtensions: ["ts", "tsx", "server.ts"],
      }),
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_STATIC_EXPORT: isGitHubPages ? "1" : "",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
