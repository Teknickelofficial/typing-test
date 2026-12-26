import {
  getElapsedMs,
  type TestResumeSnapshot,
  type TestState,
  type TestStats,
} from "./engine";

/** Running totals for every chapter finished so far in one book session. */
export type CompletedBookTotals = {
  elapsedMs: number;
  correctChars: number;
  typedChars: number;
  correctKeystrokes: number;
  incorrectKeystrokes: number;
  chaptersDone: number;
};

export const EMPTY_BOOK_TOTALS: CompletedBookTotals = {
  elapsedMs: 0,
  correctChars: 0,
  typedChars: 0,
  correctKeystrokes: 0,
  incorrectKeystrokes: 0,
  chaptersDone: 0,
};

export type StoredBookProgress = {
  version: 1;
  bookId: string;
  chapterIndex: number;
  completed: CompletedBookTotals;
  snapshot: TestResumeSnapshot | null;
  finished: boolean;
  updatedAt: number;
};

const PROGRESS_PREFIX = "typewright:book-progress:v1:";

export function bookProgressKey(bookId: string): string {
  return `${PROGRESS_PREFIX}${bookId}`;
}

export function addCompletedChapter(
  completed: CompletedBookTotals,
  chapterStats: Pick<
    TestStats,
    "elapsedMs" | "correctChars" | "typedChars" | "accuracy"
  >,
  kr: { correctKeystrokes: number; incorrectKeystrokes: number },
): CompletedBookTotals {
  return {
    elapsedMs: completed.elapsedMs + Math.max(0, chapterStats.elapsedMs),
    correctChars: completed.correctChars + chapterStats.correctChars,
    typedChars: completed.typedChars + chapterStats.typedChars,
    correctKeystrokes: completed.correctKeystrokes + kr.correctKeystrokes,
    incorrectKeystrokes:
      completed.incorrectKeystrokes + kr.incorrectKeystrokes,
    chaptersDone: completed.chaptersDone + 1,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function speedStats(
  elapsedMs: number,
  correctChars: number,
  typedChars: number,
  correctKeystrokes: number,
  incorrectKeystrokes: number,
): Pick<
  TestStats,
  "netWpm" | "rawWpm" | "accuracy" | "correctChars" | "incorrectChars" | "typedChars"
> {
  const minutes = Math.max(elapsedMs, 1) / 60_000;
  const hasTime = elapsedMs > 0;
  const totalKeystrokes = correctKeystrokes + incorrectKeystrokes;
  const accuracy =
    totalKeystrokes === 0 ? 100 : (correctKeystrokes / totalKeystrokes) * 100;
  return {
    netWpm: hasTime ? Math.round(correctChars / 5 / minutes) : 0,
    rawWpm: hasTime ? Math.round(totalKeystrokes / 5 / minutes) : 0,
    accuracy: round1(accuracy),
    correctChars,
    incorrectChars: Math.max(0, typedChars - correctChars),
    typedChars,
  };
}

/**
 * Cumulative stats while a chapter is still in progress: completed chapters
 * plus the live chapter, with progress expressed over the whole book.
 */
export function computeAggregateStats(options: {
  completed: CompletedBookTotals;
  state: TestState;
  target: string[];
  chapterChars: number;
  completedCharsBefore: number;
  totalChars: number;
}): TestStats {
  const { completed, state, target, chapterChars, completedCharsBefore, totalChars } = options;
  let currentCorrect = 0;
  for (let i = 0; i < state.typed.length; i++) {
    if (state.typed[i] === target[i]) currentCorrect++;
  }
  const elapsedMs = completed.elapsedMs + getElapsedMs(state);
  const correctChars = completed.correctChars + currentCorrect;
  const typedChars = completed.typedChars + state.typed.length;
  const correctKeystrokes = completed.correctKeystrokes + state.correctKeystrokes;
  const incorrectKeystrokes = completed.incorrectKeystrokes + state.incorrectKeystrokes;
  const speeds = speedStats(elapsedMs, correctChars, typedChars, correctKeystrokes, incorrectKeystrokes);
  const chapterFraction =
    target.length === 0 ? 0 : Math.min(1, state.typed.length / target.length);
  const progress =
    totalChars <= 0
      ? 1
      : Math.min(1, (completedCharsBefore + chapterFraction * chapterChars) / totalChars);

  return {
    ...speeds,
    elapsedMs,
    remainingMs: 0,
    timeLeftSec: 0,
    progress,
  };
}

/** Cumulative stats for a checkpoint or the final book-complete screen. */
export function computeCompletedStats(
  completed: CompletedBookTotals,
  totalChars: number,
): TestStats {
  const speeds = speedStats(
    completed.elapsedMs,
    completed.correctChars,
    completed.typedChars,
    completed.correctKeystrokes,
    completed.incorrectKeystrokes,
  );
  return {
    ...speeds,
    elapsedMs: completed.elapsedMs,
    remainingMs: 0,
    timeLeftSec: 0,
    progress: totalChars > 0 ? 1 : 0,
  };
}

function finiteNonNegative(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function parseCompleted(raw: unknown): CompletedBookTotals | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  return {
    elapsedMs: finiteNonNegative(record.elapsedMs),
    correctChars: finiteNonNegative(record.correctChars),
    typedChars: finiteNonNegative(record.typedChars),
    correctKeystrokes: finiteNonNegative(record.correctKeystrokes),
    incorrectKeystrokes: finiteNonNegative(record.incorrectKeystrokes),
    chaptersDone: finiteNonNegative(record.chaptersDone),
  };
}

function parseSnapshot(raw: unknown): TestResumeSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.typed !== "string") return null;
  return {
    typed: record.typed,
    accumulatedMs: finiteNonNegative(record.accumulatedMs),
    correctKeystrokes: finiteNonNegative(record.correctKeystrokes),
    incorrectKeystrokes: finiteNonNegative(record.incorrectKeystrokes),
  };
}

/** Validate stored JSON before it is allowed back into a session. */
export function parseStoredBookProgress(
  raw: unknown,
  bookId: string,
  chapterCount: number,
): StoredBookProgress | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== 1 || record.bookId !== bookId) return null;
  if (chapterCount <= 0) return null;
  const chapterIndex =
    typeof record.chapterIndex === "number" && Number.isInteger(record.chapterIndex)
      ? Math.min(Math.max(record.chapterIndex, 0), chapterCount - 1)
      : 0;
  const snapshot = parseSnapshot(record.snapshot);
  return {
    version: 1,
    bookId,
    chapterIndex,
    completed: parseCompleted(record.completed) ?? { ...EMPTY_BOOK_TOTALS },
    snapshot,
    finished: record.finished === true,
    updatedAt: finiteNonNegative(record.updatedAt, Date.now()),
  };
}

export function readStoredBookProgress(
  bookId: string,
  chapterCount: number,
): StoredBookProgress | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(bookProgressKey(bookId));
    if (!raw) return null;
    return parseStoredBookProgress(JSON.parse(raw), bookId, chapterCount);
  } catch {
    return null;
  }
}

export function writeStoredBookProgress(progress: StoredBookProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      bookProgressKey(progress.bookId),
      JSON.stringify(progress),
    );
  } catch {
    // Ignore quota/privacy failures: the session still works in memory.
  }
}

export function clearStoredBookProgress(bookId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(bookProgressKey(bookId));
  } catch {
    // Ignore.
  }
}
