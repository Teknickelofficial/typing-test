import { books, type Book, type BookExcerpt } from "@/content/books";
import type { FullBook, FullBookMeta } from "./full-books";
import { wordCount } from "./text";

export type BookPassage = {
  kind: "book";
  id: string;
  bookId: string;
  excerptId: string;
  title: string;
  author: string;
  year: number;
  label: string;
  tone: string;
  text: string;
  sourceUrl: string;
  /** Present when this passage is one chapter of a full-book session. */
  fullBook?: {
    chapterIndex: number;
    chapterCount: number;
    totalWords: number;
    totalChars: number;
  };
};

/** Shape returned by POST /api/extract when ok is true. */
export type ExtractedArticleResponse = {
  ok: true;
  title: string;
  byline: string;
  siteName: string;
  text: string;
  wordCount: number;
  truncated: boolean;
  method: "readability" | "semantic-fallback";
  url: string;
  requestedUrl: string;
};

export type ArticlePassage = {
  kind: "article";
  id: string;
  title: string;
  siteName: string;
  byline: string;
  url: string;
  requestedUrl: string;
  text: string;
  truncated: boolean;
  wordCount: number;
};

export type Passage = BookPassage | ArticlePassage;

export function bookPassage(book: Book, excerpt: BookExcerpt): BookPassage {
  return {
    kind: "book",
    id: `book:${excerpt.id}`,
    bookId: book.id,
    excerptId: excerpt.id,
    title: book.title,
    author: book.author,
    year: book.year,
    label: excerpt.label,
    tone: book.tone,
    text: excerpt.text,
    sourceUrl: book.sourceUrl,
  };
}

export function allBookPassages(): BookPassage[] {
  return books.flatMap((book) =>
    book.excerpts.map((excerpt) => bookPassage(book, excerpt)),
  );
}

export function findBookById(bookId: string): Book | null {
  return books.find((entry) => entry.id === bookId) ?? null;
}

/** Builds the passage for one chapter of a full-book Free session. */
export function fullBookChapterPassage(
  book: Book,
  fullBook: FullBook,
  chapterIndex: number,
  meta: FullBookMeta | null,
): BookPassage {
  const safeIndex = Math.min(
    Math.max(0, chapterIndex),
    Math.max(0, fullBook.chapters.length - 1),
  );
  const chapter = fullBook.chapters[safeIndex];
  return {
    kind: "book",
    id: `book:${book.id}:full:${safeIndex}`,
    bookId: book.id,
    excerptId: `full:${safeIndex}`,
    title: book.title,
    author: book.author,
    year: book.year,
    label: chapter?.label ?? "Full book",
    tone: book.tone,
    text: chapter?.text ?? "",
    sourceUrl: book.sourceUrl,
    fullBook: {
      chapterIndex: safeIndex,
      chapterCount: fullBook.chapters.length,
      totalWords: meta?.words ?? wordCount(fullBook.chapters.map((entry) => entry.text).join(" ")),
      totalChars: meta?.chars ?? fullBook.chapters.reduce((sum, entry) => sum + entry.text.length, 0),
    },
  };
}

export function findBookPassage(
  bookId: string,
  excerptId?: string,
): BookPassage | null {
  const book = books.find((entry) => entry.id === bookId);
  if (!book) return null;
  const excerpt =
    book.excerpts.find((entry) => entry.id === excerptId) ?? book.excerpts[0];
  return excerpt ? bookPassage(book, excerpt) : null;
}

export function articlePassage(article: ExtractedArticleResponse): ArticlePassage {
  let host = "";
  try {
    host = new URL(article.url).hostname.replace(/^www\./, "");
  } catch {
    host = article.siteName;
  }
  return {
    kind: "article",
    id: `article:${article.url}`,
    title: article.title || host || "Untitled article",
    siteName: article.siteName || host,
    byline: article.byline,
    url: article.url,
    requestedUrl: article.requestedUrl,
    text: article.text,
    truncated: article.truncated,
    wordCount: article.wordCount,
  };
}

export const DEFAULT_PASSAGE: Passage = bookPassage(
  books[0],
  books[0].excerpts[0],
);

export function passageWordCount(passage: Passage): number {
  return wordCount(passage.text);
}

/** The line under the title: author and excerpt, or site and byline. */
export function passageAttribution(passage: Passage): string {
  if (passage.kind === "book") {
    return `${passage.author} · ${passage.year}`;
  }
  const parts = [passage.siteName];
  if (passage.byline) parts.push(passage.byline);
  return parts.filter(Boolean).join(" · ");
}

function randomOtherPassage(excludeId?: string): Passage {
  const pool = allBookPassages().filter((entry) => entry.id !== excludeId);
  const list = pool.length > 0 ? pool : allBookPassages();
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * "Another passage": for a book, move to its other excerpt (falling back to a
 * random excerpt if the book has only one); for a pasted link, pick a random
 * library excerpt so the next test is ready immediately.
 */
export function nextPassage(current: Passage): Passage {
  if (current.kind === "book") {
    const book = books.find((entry) => entry.id === current.bookId);
    if (book && book.excerpts.length > 1) {
      const index = book.excerpts.findIndex(
        (entry) => entry.id === current.excerptId,
      );
      const next = book.excerpts[(index + 1) % book.excerpts.length];
      if (next && next.id !== current.excerptId) return bookPassage(book, next);
    }
  }
  return randomOtherPassage(current.id);
}
