import { describe, expect, it } from "vitest";
import {
  clampTypedValue,
  normalizeTypingText,
  splitGraphemes,
  wordCount,
} from "@/lib/typing/text";

describe("typing text helpers", () => {
  it("normalizes curly punctuation, dashes, ellipses and whitespace", () => {
    expect(
      normalizeTypingText("  \u201CHello,\u201D she said\u2014\u201Cdon\u2019t\u2026\u201D\r\n\r\nNext\tline  "),
    ).toBe('"Hello," she said - "don\'t..." Next line');
  });

  it("removes zero-width and control characters", () => {
    expect(normalizeTypingText("a\u200Bb\u0000c\u00A0d")).toBe("ab c d");
  });

  it("keeps letters from other languages intact", () => {
    expect(normalizeTypingText("Café déjà vu — 東京")).toBe("Café déjà vu - 東京");
  });

  it("splits emoji and combined characters as single graphemes", () => {
    const parts = splitGraphemes("a👩‍👩‍👧‍👦e\u0301b");
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe("a");
    expect(parts[2]).toBe("e\u0301");
  });

  it("clamps typed input by grapheme rather than UTF-16 code unit", () => {
    expect(clampTypedValue("ab😀cd", 3)).toEqual(["a", "b", "😀"]);
  });

  it("counts words in normalized text", () => {
    expect(wordCount("  one two\n three  ")).toBe(3);
    expect(wordCount("   ")).toBe(0);
  });
});
