import { afterEach, describe, expect, it, vi } from "vitest";

async function loadSitePath(env: {
  basePath?: string;
  staticExport?: string;
}) {
  vi.resetModules();
  if (env.basePath === undefined) delete process.env.NEXT_PUBLIC_BASE_PATH;
  else process.env.NEXT_PUBLIC_BASE_PATH = env.basePath;
  if (env.staticExport === undefined) {
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
  } else {
    process.env.NEXT_PUBLIC_STATIC_EXPORT = env.staticExport;
  }
  return import("@/lib/site-path");
}

describe("site path helpers", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_BASE_PATH;
    delete process.env.NEXT_PUBLIC_STATIC_EXPORT;
    vi.resetModules();
  });

  it("leaves URLs unchanged on a root deployment", async () => {
    const { BASE_PATH, IS_STATIC_EXPORT, withBasePath } =
      await loadSitePath({});
    expect(BASE_PATH).toBe("");
    expect(IS_STATIC_EXPORT).toBe(false);
    expect(withBasePath("/sounds/nk-cream/a.mp3")).toBe(
      "/sounds/nk-cream/a.mp3",
    );
    expect(withBasePath("/")).toBe("/");
    expect(withBasePath("/builder")).toBe("/builder");
  });

  it("prefixes root-relative URLs for a sub-path deployment", async () => {
    const { BASE_PATH, withBasePath } = await loadSitePath({
      basePath: "/typing-test",
    });
    expect(BASE_PATH).toBe("/typing-test");
    expect(withBasePath("/sounds/nk-cream/a.mp3")).toBe(
      "/typing-test/sounds/nk-cream/a.mp3",
    );
    expect(withBasePath("/og.png")).toBe("/typing-test/og.png");
    expect(withBasePath("/builder")).toBe("/typing-test/builder");
    expect(withBasePath("/")).toBe("/typing-test/");
  });

  it("never double-prefixes or rewrites external and relative URLs", async () => {
    const { withBasePath } = await loadSitePath({ basePath: "/typing-test/" });
    expect(withBasePath("/typing-test/sounds/a.mp3")).toBe(
      "/typing-test/sounds/a.mp3",
    );
    expect(withBasePath("/typing-test")).toBe("/typing-test");
    expect(withBasePath("/typing-test/")).toBe("/typing-test/");
    expect(withBasePath("https://example.com/a.mp3")).toBe(
      "https://example.com/a.mp3",
    );
    expect(withBasePath("sounds/a.mp3")).toBe("sounds/a.mp3");
  });

  it("reports static exports", async () => {
    const { IS_STATIC_EXPORT } = await loadSitePath({ staticExport: "1" });
    expect(IS_STATIC_EXPORT).toBe(true);
  });
});
