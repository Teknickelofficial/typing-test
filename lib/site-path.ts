/**
 * Deployment path helpers.
 *
 * GitHub Pages project sites are served from a sub-path such as
 * https://<user>.github.io/typing-test/, configured through `basePath` in
 * next.config.ts. Next.js prefixes pages and `next/link` hrefs automatically,
 * but root-relative URLs built by hand (sound files, metadata images, the
 * manifest, share links) have to be prefixed with `withBasePath`.
 *
 * `NEXT_PUBLIC_BASE_PATH` is inlined at build time. It is empty for root
 * deployments (local dev, Vercel, a Node host), where these helpers are no-ops.
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(
  /\/+$/,
  "",
);

/** True when the site was built as a static export (no server routes). */
export const IS_STATIC_EXPORT =
  process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";

/** Prefix a root-relative URL with the deployment base path, when there is one. */
export function withBasePath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return path === "/" ? `${BASE_PATH}/` : `${BASE_PATH}${path}`;
}
