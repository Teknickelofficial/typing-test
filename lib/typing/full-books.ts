import manifest from "@/content/books-full/manifest.json";

export type FullBookChapter = {
  index: number;
  label: string;
  text: string;
};

export type FullBook = {
  id: string;
  gutenbergId: number;
  chapters: FullBookChapter[];
};

export type FullBookMeta = {
  id: string;
  chapters: number;
  words: number;
  chars: number;
  first: string;
  last: string;
};

const FULL_BOOK_META = manifest as FullBookMeta[];

/**
 * Static dynamic imports: each book becomes its own lazily loaded chunk, so the
 * 5 MB of full texts never enters the initial page bundle.
 */
const LOADERS: Record<string, () => Promise<{ default: FullBook }>> = {
  pride: () => import("@/content/books-full/pride.json"),
  frankenstein: () => import("@/content/books-full/frankenstein.json"),
  "moby-dick": () => import("@/content/books-full/moby-dick.json"),
  alice: () => import("@/content/books-full/alice.json"),
  sherlock: () => import("@/content/books-full/sherlock.json"),
  dorian: () => import("@/content/books-full/dorian.json"),
  dracula: () => import("@/content/books-full/dracula.json"),
  "secret-garden": () => import("@/content/books-full/secret-garden.json"),
  walden: () => import("@/content/books-full/walden.json"),
  "call-of-the-wild": () => import("@/content/books-full/call-of-the-wild.json"),
};

export function getFullBookMeta(bookId: string): FullBookMeta | null {
  return FULL_BOOK_META.find((entry) => entry.id === bookId) ?? null;
}

export function listFullBookMeta(): FullBookMeta[] {
  return FULL_BOOK_META;
}

export function hasFullBook(bookId: string): boolean {
  return Object.prototype.hasOwnProperty.call(LOADERS, bookId);
}

export async function loadFullBook(bookId: string): Promise<FullBook | null> {
  const loader = LOADERS[bookId];
  if (!loader) return null;
  try {
    const loaded = await loader();
    const book = loaded.default;
    if (!book || !Array.isArray(book.chapters) || book.chapters.length === 0) {
      return null;
    }
    return book;
  } catch {
    return null;
  }
}

/** Character offset of each chapter, used to express overall book progress. */
export function chapterOffsets(book: FullBook): number[] {
  const offsets: number[] = [];
  let total = 0;
  for (const chapter of book.chapters) {
    offsets.push(total);
    total += chapter.text.length;
  }
  offsets.push(total);
  return offsets;
}
