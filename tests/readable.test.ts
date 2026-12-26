import { describe, expect, it } from "vitest";
import { extractArticleFromHtml } from "@/lib/extract/readable";

const longParagraph = (subject: string) =>
  `${subject} began quietly enough, with a notebook on the kitchen table and a pencil worn down to the wood. ` +
  "The morning light moved slowly across the floor while the city woke beyond the window. " +
  "Every few minutes a tram passed, and every time it passed the glass in the cupboard answered with a small, bright rattle. " +
  "She wrote down what she saw, not what she guessed, and the page filled with ordinary things made precise. " +
  "By noon the notebook was half full and the kettle had gone cold twice. " +
  "It was not a dramatic scene, but it was the kind of scene that stays with a reader, because it asked for attention and gave something back. " +
  "When the rain finally arrived, she closed the window, sharpened the pencil again, and kept going until the room grew dark.";

const articleHtml = `<!doctype html>
<html>
  <head><title>Site Name | The Quiet Morning</title></head>
  <body>
    <header><a href="/">Home</a><nav><a href="/news">News</a><a href="/about">About</a></nav></header>
    <main>
      <article>
        <h1>The Quiet Morning</h1>
        <p class="byline">By Ada Writer</p>
        ${Array.from({ length: 8 }, (_, i) => `<p>${longParagraph(`Paragraph ${i + 1}.`)}</p>`).join("\n")}
      </article>
    </main>
    <aside>Subscribe to our newsletter for more stories.</aside>
    <footer>Copyright Example</footer>
    <script>window.__SECRET__ = "should not appear";</script>
  </body>
</html>`;

describe("article extraction", () => {
  it("pulls the article body and drops navigation, scripts and footer", () => {
    const result = extractArticleFromHtml(articleHtml, "https://example.com/story");
    expect(result).not.toBeNull();
    expect(result?.text).toContain("began quietly enough");
    expect(result?.text).toContain("kept going until the room grew dark");
    expect(result?.text).not.toContain("Subscribe to our newsletter");
    expect(result?.text).not.toContain("window.__SECRET__");
    expect(result?.text).not.toContain("Copyright Example");
    expect(result?.text).not.toMatch(/\n/);
    expect(result?.wordCount).toBeGreaterThan(300);
    expect(result?.truncated).toBe(false);
    expect(result?.method).toBe("readability");
  });

  it("falls back to the main element when there is no readable article", () => {
    const paragraphs = Array.from({ length: 8 }, (_, i) => `<p>${longParagraph(`Part ${i + 1}.`)}</p>`).join("");
    const html = `<html><head><title>Notes</title></head><body><nav>Home About</nav><main>${paragraphs}</main><footer>Footer links</footer></body></html>`;
    const result = extractArticleFromHtml(html, "https://example.org/notes");
    expect(result).not.toBeNull();
    expect(result?.text).toContain("Part 1.");
    expect(result?.text).not.toContain("Home About");
    expect(result?.text).not.toContain("Footer links");
    expect(result?.title).toBe("Notes");
    expect(result?.siteName).toBe("example.org");
  });

  it("returns null for pages with almost no text", () => {
    const html = `<html><head><title>Empty</title></head><body><main><p>Just a moment.</p></main></body></html>`;
    expect(extractArticleFromHtml(html, "https://example.org/empty")).toBeNull();
  });

  it("caps very long text at a sentence boundary", () => {
    const paragraph = longParagraph("A long piece.");
    const article = `<html><head><title>Long</title></head><body><article>${`<p>${paragraph.repeat(30)}</p>`}</article></body></html>`;
    const result = extractArticleFromHtml(article, "https://example.org/long");
    expect(result?.truncated).toBe(true);
    expect(result?.text.length).toBeLessThanOrEqual(20_000);
    expect(result?.text.endsWith(".")).toBe(true);
  });
});
