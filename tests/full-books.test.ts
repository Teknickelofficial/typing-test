import { describe, expect, it } from "vitest";
import {
  chapterOffsets,
  getFullBookMeta,
  hasFullBook,
  loadFullBook,
  listFullBookMeta,
} from "@/lib/typing/full-books";

describe("full books", () => {
  it("lists metadata for all ten library books", () => {
    const meta = listFullBookMeta();
    expect(meta).toHaveLength(10);
    for (const entry of meta) {
      expect(hasFullBook(entry.id)).toBe(true);
      expect(entry.chapters).toBeGreaterThan(0);
      expect(entry.words).toBeGreaterThan(10_000);
      expect(entry.chars).toBeGreaterThan(entry.words * 4);
      expect(getFullBookMeta(entry.id)?.id).toBe(entry.id);
    }
  });

  it("lazily loads every book with non-empty chapters matching its metadata", async () => {
    for (const entry of listFullBookMeta()) {
      const book = await loadFullBook(entry.id);
      expect(book, entry.id).not.toBeNull();
      if (!book) continue;
      expect(book.id).toBe(entry.id);
      expect(book.chapters).toHaveLength(entry.chapters);
      const totalChars = book.chapters.reduce(
        (sum, chapter) => sum + chapter.text.length,
        0,
      );
      expect(totalChars).toBe(entry.chars);
      for (const chapter of book.chapters) {
        expect(chapter.text.length).toBeGreaterThan(20);
        expect(chapter.label.length).toBeGreaterThan(0);
      }
      const offsets = chapterOffsets(book);
      expect(offsets).toHaveLength(book.chapters.length + 1);
      expect(offsets[0]).toBe(0);
      expect(offsets[offsets.length - 1]).toBe(totalChars);
    }
  }, 30_000);

  it("returns null for unknown books without throwing", async () => {
    expect(hasFullBook("not-a-book")).toBe(false);
    expect(await loadFullBook("not-a-book")).toBeNull();
    expect(getFullBookMeta("not-a-book")).toBeNull();
  });
});
