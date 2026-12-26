const DASHES = /[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g;
const SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B\u2032\u2035]/g;
const DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F\u2033\u2036]/g;

/**
 * Makes arbitrary article text comfortable to type: straight quotes, spaced
 * hyphens, no newlines, no control characters, and single spaces.
 *
 * This deliberately keeps letters from other languages intact. Typing tests
 * should not silently rewrite someone else's words into English.
 */
export function normalizeTypingText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(SINGLE_QUOTES, "'")
    .replace(DOUBLE_QUOTES, '"')
    .replace(DASHES, " - ")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

export type TextSegmenter = {
  segment(input: string): Iterable<{ segment: string }>;
};

let segmenter: TextSegmenter | null | undefined;

function getSegmenter(): TextSegmenter | null {
  if (segmenter !== undefined) return segmenter;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  } else {
    segmenter = null;
  }
  return segmenter;
}

/**
 * Splits text into user-perceived characters so an emoji or accented letter
 * counts as one keystroke instead of being torn apart.
 */
export function splitGraphemes(input: string): string[] {
  if (!input) return [];
  const activeSegmenter = getSegmenter();
  if (!activeSegmenter) return Array.from(input);
  return Array.from(activeSegmenter.segment(input), (part) => part.segment);
}

export function clampTypedValue(value: string, maxGraphemes: number): string[] {
  return splitGraphemes(value).slice(0, maxGraphemes);
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
