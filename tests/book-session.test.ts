import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addCompletedChapter,
  bookProgressKey,
  clearStoredBookProgress,
  computeAggregateStats,
  computeCompletedStats,
  EMPTY_BOOK_TOTALS,
  parseStoredBookProgress,
  readStoredBookProgress,
  writeStoredBookProgress,
  type CompletedBookTotals,
  type StoredBookProgress,
} from "@/lib/typing/book-session";
import { createTestState, testReducer } from "@/lib/typing/engine";
import { splitGraphemes } from "@/lib/typing/text";

const baseTotals: CompletedBookTotals = {
  elapsedMs: 60_000,
  correctChars: 250,
  typedChars: 260,
  correctKeystrokes: 252,
  incorrectKeystrokes: 8,
  chaptersDone: 1,
};

describe("full-book statistics", () => {
  it("accumulates chapters into whole-book totals", () => {
    const next = addCompletedChapter(
      baseTotals,
      { elapsedMs: 30_000, correctChars: 120, typedChars: 125, accuracy: 95 },
      { correctKeystrokes: 120, incorrectKeystrokes: 5 },
    );
    expect(next).toEqual({
      elapsedMs: 90_000,
      correctChars: 370,
      typedChars: 385,
      correctKeystrokes: 372,
      incorrectKeystrokes: 13,
      chaptersDone: 2,
    });
  });

  it("ignores negative elapsed time from malformed stats", () => {
    const next = addCompletedChapter(
      EMPTY_BOOK_TOTALS,
      { elapsedMs: -500, correctChars: 0, typedChars: 0, accuracy: 100 },
      { correctKeystrokes: 0, incorrectKeystrokes: 0 },
    );
    expect(next.elapsedMs).toBe(0);
    expect(next.chaptersDone).toBe(1);
  });

  it("mixes completed chapters with the live chapter, weighted by book length", () => {
    const target = splitGraphemes("abcdefghij"); // 10 chars
    const state = testReducer(
      createTestState("live"),
      { type: "input", value: "abcde", now: 1_000 },
      { target, durationMs: null, resetKey: "live" },
    );
    const live = testReducer(
      state,
      { type: "tick", now: 4_000 },
      { target, durationMs: null, resetKey: "live" },
    );

    const stats = computeAggregateStats({
      completed: baseTotals,
      state: live,
      target,
      chapterChars: 100,
      completedCharsBefore: 200,
      totalChars: 500,
    });

    // 200 completed chars + half of a 100-char chapter over 500 total chars.
    expect(stats.progress).toBeCloseTo(0.5, 6);
    expect(stats.correctChars).toBe(255);
    expect(stats.typedChars).toBe(265);
    expect(stats.incorrectChars).toBe(10);
    // 255 correct chars in 63 seconds = 48.57 WPM -> 49.
    expect(stats.netWpm).toBe(49);
    // (252 correct + 8 incorrect) + 5 correct = 265 keystrokes in 63s
    // = 50.47 -> 50.
    expect(stats.rawWpm).toBe(50);
    // 257 correct keystrokes of 265 = 96.98% -> 97%.
    expect(stats.accuracy).toBe(97);
    expect(stats.elapsedMs).toBe(63_000);
  });

  it("computes final book totals with full progress", () => {
    const stats = computeCompletedStats(baseTotals, 500);
    expect(stats.progress).toBe(1);
    // 250 correct chars in 1 minute = 50 WPM.
    expect(stats.netWpm).toBe(50);
    // 260 keystrokes in 1 minute = 52 WPM.
    expect(stats.rawWpm).toBe(52);
    // 252 / 260 = 96.9%.
    expect(stats.accuracy).toBe(96.9);
    expect(stats.remainingMs).toBe(0);
  });

  it("reports zero speed but full progress for empty totals", () => {
    const stats = computeCompletedStats(EMPTY_BOOK_TOTALS, 0);
    expect(stats.netWpm).toBe(0);
    expect(stats.rawWpm).toBe(0);
    expect(stats.accuracy).toBe(100);
    expect(stats.progress).toBe(0);
  });
});

describe("stored book progress validation", () => {
  const valid: StoredBookProgress = {
    version: 1,
    bookId: "alice",
    chapterIndex: 3,
    completed: baseTotals,
    snapshot: {
      typed: "Down the rabbit-hole",
      accumulatedMs: 4_200,
      correctKeystrokes: 20,
      incorrectKeystrokes: 1,
    },
    finished: false,
    updatedAt: 123_456,
  };

  it("accepts a well-formed record", () => {
    expect(parseStoredBookProgress(valid, "alice", 12)).toEqual(valid);
  });

  it("rejects wrong versions, books and non-positive chapter counts", () => {
    expect(parseStoredBookProgress({ ...valid, version: 2 }, "alice", 12)).toBeNull();
    expect(parseStoredBookProgress(valid, "pride", 12)).toBeNull();
    expect(parseStoredBookProgress(valid, "alice", 0)).toBeNull();
    expect(parseStoredBookProgress(null, "alice", 12)).toBeNull();
    expect(parseStoredBookProgress("nope", "alice", 12)).toBeNull();
  });

  it("clamps chapter indexes and repairs malformed totals", () => {
    const parsed = parseStoredBookProgress(
      {
        ...valid,
        chapterIndex: 999,
        completed: { elapsedMs: -5, correctChars: "lots", chaptersDone: 2 },
        snapshot: { typed: 42 },
        finished: "yes",
        updatedAt: Number.NaN,
      },
      "alice",
      12,
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.chapterIndex).toBe(11);
    expect(parsed?.completed).toEqual({ ...EMPTY_BOOK_TOTALS, chaptersDone: 2 });
    expect(parsed?.snapshot).toBeNull();
    expect(parsed?.finished).toBe(false);
    expect(parsed?.updatedAt).toBeGreaterThan(0);
  });

  it("clamps a negative or fractional chapter index", () => {
    expect(
      parseStoredBookProgress({ ...valid, chapterIndex: -4 }, "alice", 12)?.chapterIndex,
    ).toBe(0);
    expect(
      parseStoredBookProgress({ ...valid, chapterIndex: 2.5 }, "alice", 12)?.chapterIndex,
    ).toBe(0);
  });

  it("round-trips through localStorage and clears cleanly", () => {
    const store = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    };
    vi.stubGlobal("window", { localStorage });
    try {
      writeStoredBookProgress(valid);
      expect(store.has(bookProgressKey("alice"))).toBe(true);
      expect(readStoredBookProgress("alice", 12)).toEqual(valid);
      expect(readStoredBookProgress("alice", 0)).toBeNull();
      expect(readStoredBookProgress("pride", 12)).toBeNull();

      store.set(bookProgressKey("alice"), "{not json");
      expect(readStoredBookProgress("alice", 12)).toBeNull();

      writeStoredBookProgress(valid);
      clearStoredBookProgress("alice");
      expect(readStoredBookProgress("alice", 12)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("degrades safely when storage throws", () => {
    const localStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    vi.stubGlobal("window", { localStorage });
    try {
      expect(readStoredBookProgress("alice", 12)).toBeNull();
      expect(() => writeStoredBookProgress(valid)).not.toThrow();
      expect(() => clearStoredBookProgress("alice")).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
