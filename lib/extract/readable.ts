import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import { normalizeTypingText, wordCount } from "@/lib/typing/text";

export const MIN_EXTRACTED_CHARS = 240;
export const MAX_EXTRACTED_CHARS = 20_000;

export type ExtractedArticle = {
  title: string;
  byline: string;
  siteName: string;
  text: string;
  wordCount: number;
  truncated: boolean;
  method: "readability" | "semantic-fallback";
};

export type ExtractionResult = ExtractedArticle | null;

function tidyLine(input: string | null | undefined, maxLength: number): string {
  if (!input) return "";
  return input.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function trimToLimit(text: string, limit: number): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false };
  const slice = text.slice(0, limit);
  const lastBreak = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  const cut = lastBreak > limit * 0.6 ? slice.slice(0, lastBreak + 1) : slice.slice(0, slice.lastIndexOf(" "));
  return { text: cut.trim(), truncated: true };
}

function stripFallbackChrome(root: Element) {
  const noisy = root.querySelectorAll(
    "script, style, noscript, template, svg, canvas, iframe, nav, aside, footer, header, form, button, select, dialog, [aria-hidden='true'], [role='navigation'], [role='banner'], [role='contentinfo'], [role='complementary']",
  );
  for (const node of Array.from(noisy)) node.remove();
}

/**
 * Extracts the main readable body of an HTML document. Readability is tried
 * first; if it cannot make sense of the page we fall back to the largest
 * semantic container (<article>, then <main>, then <body>) with chrome removed.
 */
export function extractArticleFromHtml(html: string, url: string): ExtractionResult {
  let dom: JSDOM;
  try {
    dom = new JSDOM(html, { url });
  } catch {
    return null;
  }

  const document = dom.window.document;
  const fallbackTitle = tidyLine(document.title, 160);
  const hostname = (() => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();

  let title = fallbackTitle;
  let byline = "";
  let siteName = hostname;
  let rawText = "";
  let method: ExtractedArticle["method"] = "readability";

  try {
    const reader = new Readability(document.cloneNode(true) as Document, {
      charThreshold: MIN_EXTRACTED_CHARS,
      keepClasses: false,
    });
    const article = reader.parse();
    if (article?.textContent) {
      const normalized = normalizeTypingText(article.textContent);
      if (normalized.length >= MIN_EXTRACTED_CHARS) {
        title = tidyLine(article.title, 160) || fallbackTitle;
        byline = tidyLine(article.byline, 100);
        siteName = tidyLine(article.siteName, 80) || hostname;
        rawText = normalized;
      }
    }
  } catch {
    // Fall through to the semantic fallback below.
  }

  if (!rawText) {
    const candidate =
      document.querySelector("article") ??
      document.querySelector("main") ??
      document.body;
    if (!candidate) return null;
    const clone = candidate.cloneNode(true) as Element;
    stripFallbackChrome(clone);
    const normalized = normalizeTypingText(clone.textContent ?? "");
    if (normalized.length < MIN_EXTRACTED_CHARS) return null;
    rawText = normalized;
    method = "semantic-fallback";
  }

  const { text, truncated } = trimToLimit(rawText, MAX_EXTRACTED_CHARS);
  if (text.length < MIN_EXTRACTED_CHARS) return null;

  return {
    title: title || hostname || "Untitled page",
    byline,
    siteName,
    text,
    wordCount: wordCount(text),
    truncated,
    method,
  };
}
