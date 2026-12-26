"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addCompletedChapter,
  clearStoredBookProgress,
  computeAggregateStats,
  computeCompletedStats,
  EMPTY_BOOK_TOTALS,
  readStoredBookProgress,
  writeStoredBookProgress,
  type CompletedBookTotals,
  type StoredBookProgress,
} from "@/lib/typing/book-session";
import {
  computeStats,
  type TestResumeSnapshot,
  type TestStats,
  type TestStatus,
} from "@/lib/typing/engine";
import {
  getFullBookMeta,
  loadFullBook,
  type FullBook,
  type FullBookMeta,
} from "@/lib/typing/full-books";
import {
  findBookById,
  fullBookChapterPassage,
  type Passage,
} from "@/lib/typing/sources";
import type { TestDurationSec } from "./use-keyboard-preferences";
import { useTypingTest } from "./use-typing-test";

export type ChapterCheckpoint = {
  chapterIndex: number;
  chapterCount: number;
  chapterLabel: string;
  hasNext: boolean;
  isFinal: boolean;
  chapterStats: TestStats;
  overallStats: TestStats;
  nextLabel?: string;
};

export type FullBookInfo = {
  bookId: string;
  chapterIndex: number;
  chapterCount: number;
  chapterLabel: string;
  percent: number;
  chaptersDone: number;
  totalChars: number;
};

export type UseTypingSessionOptions = {
  /** The passage picked in the library, before any full-book expansion. */
  basePassage: Passage;
  durationSec: TestDurationSec;
  /** Changes on every explicit source selection. */
  sourceKey: string;
  autoFocusOnReset?: boolean;
};

const ZERO_STATS: TestStats = {
  elapsedMs: 0,
  remainingMs: 0,
  timeLeftSec: 0,
  netWpm: 0,
  rawWpm: 0,
  accuracy: 100,
  correctChars: 0,
  incorrectChars: 0,
  typedChars: 0,
  progress: 0,
};

type LoadedBook = {
  bookId: string;
  book: FullBook;
  meta: FullBookMeta | null;
};

function bookCharCount(book: FullBook, meta: FullBookMeta | null): number {
  return meta?.chars ?? book.chapters.reduce((sum, chapter) => sum + chapter.text.length, 0);
}

/**
 * One controller for every typing mode:
 * - timed and Free articles use the selected passage directly;
 * - Free + a book lazily loads the complete text, runs it chapter by chapter,
 *   accumulates whole-book stats, and checkpoints progress in localStorage.
 */
export function useTypingSession({
  basePassage,
  durationSec,
  sourceKey,
  autoFocusOnReset = false,
}: UseTypingSessionOptions) {
  const isFullBook = basePassage.kind === "book" && durationSec === "free";
  const bookId = basePassage.kind === "book" ? basePassage.bookId : null;

  const loadKey = isFullBook && bookId ? `${bookId}:${sourceKey}` : "";
  const [loadState, setLoadState] = useState<{
    key: string;
    loaded: LoadedBook | null;
    error: string | null;
  }>({ key: "", loaded: null, error: null });
  const [chapterIndex, setChapterIndex] = useState(0);
  const [completed, setCompleted] = useState<CompletedBookTotals>(EMPTY_BOOK_TOTALS);
  const [checkpoint, setCheckpoint] = useState<ChapterCheckpoint | null>(null);
  const [restoreSeed, setRestoreSeed] = useState<TestResumeSnapshot | null>(null);
  const [hydrationKey, setHydrationKey] = useState<string | null>(null);
  const [sessionNonce, setSessionNonce] = useState(0);

  // Whenever the requested book (or explicit re-selection) changes, drop the
  // previous book's transient state during render instead of via an effect.
  if (loadState.key !== loadKey) {
    setLoadState({ key: loadKey, loaded: null, error: null });
    setCheckpoint(null);
    setRestoreSeed(null);
    setHydrationKey(null);
  }

  const loaded = loadState.key === loadKey ? loadState.loaded : null;
  const loadError = loadState.key === loadKey ? loadState.error : null;
  const activeBook = isFullBook && loaded?.bookId === bookId ? loaded : null;
  const activeBookData = activeBook?.book ?? null;
  const chapterCount = activeBookData?.chapters.length ?? 0;
  const currentChapterIndex = activeBookData
    ? Math.min(Math.max(0, chapterIndex), chapterCount - 1)
    : 0;
  const currentChapter = activeBookData?.chapters[currentChapterIndex] ?? null;

  // Load the full text lazily whenever Free mode is paired with a book.
  useEffect(() => {
    if (!isFullBook || !bookId || !loadKey) return;
    let cancelled = false;
    const requestKey = loadKey;

    void loadFullBook(bookId).then((book) => {
      if (cancelled) return;
      if (!book) {
        setLoadState((previous) =>
          previous.key === requestKey
            ? { ...previous, error: "This book's full text could not be loaded." }
            : previous,
        );
        return;
      }
      const meta = getFullBookMeta(bookId);
      const stored = readStoredBookProgress(bookId, book.chapters.length);
      setLoadState((previous) =>
        previous.key === requestKey
          ? { key: requestKey, loaded: { bookId, book, meta }, error: null }
          : previous,
      );
      setSessionNonce((value) => value + 1);

      if (!stored) {
        setChapterIndex(0);
        setCompleted({ ...EMPTY_BOOK_TOTALS });
        setRestoreSeed(null);
        setCheckpoint(null);
        return;
      }

      setCompleted(stored.completed);
      if (stored.finished) {
        const lastIndex = book.chapters.length - 1;
        const overall = computeCompletedStats(
          stored.completed,
          bookCharCount(book, meta),
        );
        setChapterIndex(lastIndex);
        setRestoreSeed(null);
        setCheckpoint({
          chapterIndex: lastIndex,
          chapterCount: book.chapters.length,
          chapterLabel: book.chapters[lastIndex]?.label ?? "Book complete",
          hasNext: false,
          isFinal: true,
          chapterStats: overall,
          overallStats: overall,
        });
      } else {
        setChapterIndex(stored.chapterIndex);
        setRestoreSeed(stored.snapshot);
        setCheckpoint(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isFullBook, bookId, loadKey]);

  const typingPassage = useMemo<Passage>(() => {
    if (!isFullBook) return basePassage;
    if (!activeBook || basePassage.kind !== "book") {
      return { ...basePassage, text: "" };
    }
    const book = findBookById(activeBook.bookId);
    if (!book) return { ...basePassage, text: "" };
    return fullBookChapterPassage(
      book,
      activeBook.book,
      currentChapterIndex,
      activeBook.meta,
    );
  }, [isFullBook, basePassage, activeBook, currentChapterIndex]);

  const sessionKey = isFullBook
    ? `${basePassage.id}:full:${sourceKey}:${currentChapterIndex}:${sessionNonce}`
    : sourceKey;
  const ready = !isFullBook || (!!activeBookData && !loadError);
  const autoFocus = autoFocusOnReset && ready && !checkpoint;

  const typing = useTypingTest({
    targetText: ready ? typingPassage.text : "",
    durationSec,
    sourceKey: sessionKey,
    autoFocusOnReset: autoFocus,
  });

  const { restore } = typing;
  const hydrationId = `${sessionKey}|${durationSec}|${currentChapterIndex}|${sessionNonce}`;

  // Restore a saved in-chapter attempt after the reducer has reset the chapter.
  useEffect(() => {
    if (!isFullBook || !activeBookData) return;
    const frame = window.requestAnimationFrame(() => {
      restore(restoreSeed);
      setHydrationKey(hydrationId);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    isFullBook,
    activeBookData,
    hydrationId,
    restoreSeed,
    restore,
  ]);

  const handledChapterRef = useRef<string | null>(null);
  const totalChars = activeBook
    ? bookCharCount(activeBook.book, activeBook.meta)
    : 0;
  const completedCharsBefore = useMemo(() => {
    if (!activeBook || !currentChapter) return 0;
    let sum = 0;
    for (let i = 0; i < currentChapterIndex; i++) {
      sum += activeBook.book.chapters[i]?.text.length ?? 0;
    }
    return sum;
  }, [activeBook, currentChapter, currentChapterIndex]);

  // Bookmark the chapter as soon as it is typed to the end.
  useEffect(() => {
    if (!isFullBook || !activeBook || !currentChapter) return;
    if (hydrationKey !== hydrationId) return;
    if (typing.state.status !== "finished" || typing.state.finishReason !== "text") {
      return;
    }
    if (handledChapterRef.current === hydrationId) return;
    handledChapterRef.current = hydrationId;

    const chapterStats = computeStats(typing.state, typing.target, null);
    const updated = addCompletedChapter(completed, chapterStats, {
      correctKeystrokes: typing.state.correctKeystrokes,
      incorrectKeystrokes: typing.state.incorrectKeystrokes,
    });
    setCompleted(updated);

    const nextIndex = currentChapterIndex + 1;
    const hasNext = nextIndex < activeBook.book.chapters.length;
    const overallStats = computeCompletedStats(updated, totalChars);
    setCheckpoint({
      chapterIndex: currentChapterIndex,
      chapterCount: activeBook.book.chapters.length,
      chapterLabel: currentChapter.label,
      hasNext,
      isFinal: !hasNext,
      chapterStats,
      overallStats,
      nextLabel: hasNext ? activeBook.book.chapters[nextIndex]?.label : undefined,
    });

    const stored: StoredBookProgress = {
      version: 1,
      bookId: activeBook.bookId,
      chapterIndex: hasNext ? nextIndex : currentChapterIndex,
      completed: updated,
      snapshot: null,
      finished: !hasNext,
      updatedAt: Date.now(),
    };
    writeStoredBookProgress(stored);
  }, [
    isFullBook,
    activeBook,
    currentChapter,
    currentChapterIndex,
    hydrationId,
    hydrationKey,
    typing.state,
    typing.target,
    completed,
    totalChars,
  ]);

  // Persist the live chapter (throttled while the clock ticks, immediate on edits).
  const lastSavedRef = useRef<{ signature: string; at: number }>({
    signature: "",
    at: 0,
  });
  const liveProgressRef = useRef<StoredBookProgress | null>(null);

  useEffect(() => {
    if (!isFullBook || !activeBook || !currentChapter) {
      liveProgressRef.current = null;
      return;
    }
    const canSave =
      hydrationKey === hydrationId &&
      !checkpoint &&
      typing.state.finishReason !== "text";
    const hasLiveAttempt =
      typing.state.typed.length > 0 ||
      typing.state.status === "running" ||
      typing.state.status === "paused";

    if (!canSave || !hasLiveAttempt) {
      liveProgressRef.current = null;
      return;
    }

    const typedValue = typing.state.typed.join("");
    const progress: StoredBookProgress = {
      version: 1,
      bookId: activeBook.bookId,
      chapterIndex: currentChapterIndex,
      completed,
      snapshot: {
        typed: typedValue,
        accumulatedMs:
          typing.state.accumulatedMs +
          (typing.state.status === "running" && typing.state.activeSince !== null
            ? Math.max(0, typing.state.now - typing.state.activeSince)
            : 0),
        correctKeystrokes: typing.state.correctKeystrokes,
        incorrectKeystrokes: typing.state.incorrectKeystrokes,
      },
      finished: false,
      updatedAt: Date.now(),
    };
    liveProgressRef.current = progress;

    const signature = `${activeBook.bookId}|${currentChapterIndex}|${sessionNonce}|${typedValue}|${typing.state.correctKeystrokes}|${typing.state.incorrectKeystrokes}`;
    const now = Date.now();
    const last = lastSavedRef.current;
    const statusSettled = typing.state.status !== "running";
    const shouldWrite =
      signature !== last.signature || statusSettled || now - last.at >= 800;
    if (!shouldWrite) return;

    writeStoredBookProgress(progress);
    lastSavedRef.current = { signature, at: now };
  }, [
    isFullBook,
    activeBook,
    currentChapter,
    hydrationId,
    hydrationKey,
    checkpoint,
    typing.state,
    completed,
    currentChapterIndex,
    sessionNonce,
  ]);

  // Last-chance flush when the tab is closed or hidden.
  useEffect(() => {
    if (!isFullBook) return;
    const flush = () => {
      if (liveProgressRef.current) {
        writeStoredBookProgress({
          ...liveProgressRef.current,
          updatedAt: Date.now(),
        });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isFullBook]);

  const continueChapter = useCallback(() => {
    if (!checkpoint || checkpoint.isFinal || !checkpoint.hasNext) return;
    setCheckpoint(null);
    setRestoreSeed(null);
    setHydrationKey(null);
    lastSavedRef.current = { signature: "", at: 0 };
    setChapterIndex(checkpoint.chapterIndex + 1);
  }, [checkpoint]);

  const restartBook = useCallback(() => {
    if (!bookId) return;
    clearStoredBookProgress(bookId);
    handledChapterRef.current = null;
    liveProgressRef.current = null;
    lastSavedRef.current = { signature: "", at: 0 };
    setCompleted({ ...EMPTY_BOOK_TOTALS });
    setCheckpoint(null);
    setRestoreSeed(null);
    setHydrationKey(null);
    setChapterIndex(0);
    setSessionNonce((value) => value + 1);
  }, [bookId]);

  let viewStats: TestStats = typing.stats;
  if (isFullBook) {
    if (checkpoint) {
      viewStats = checkpoint.overallStats;
    } else if (activeBook && currentChapter) {
      viewStats = computeAggregateStats({
        completed,
        state: typing.state,
        target: typing.target,
        chapterChars: currentChapter.text.length,
        completedCharsBefore,
        totalChars,
      });
    } else {
      viewStats = ZERO_STATS;
    }
  }

  const finalBookComplete = isFullBook && checkpoint?.isFinal === true;
  const viewStatus: TestStatus = finalBookComplete
    ? "finished"
    : typing.state.status;
  const viewFinishReason = finalBookComplete
    ? "text"
    : typing.state.finishReason;
  const chapterCheckpoint =
    isFullBook && checkpoint && !checkpoint.isFinal ? checkpoint : null;

  const fullBookInfo: FullBookInfo | null =
    isFullBook && activeBook && currentChapter
      ? {
          bookId: activeBook.bookId,
          chapterIndex: currentChapterIndex,
          chapterCount,
          chapterLabel: currentChapter.label,
          percent: Math.round(viewStats.progress * 100),
          chaptersDone: completed.chaptersDone,
          totalChars,
        }
      : null;

  return {
    ...typing,
    /** Passage to display in the header and (unless loading) in the Passage. */
    passage: isFullBook && activeBook ? typingPassage : basePassage,
    stats: viewStats,
    viewStatus,
    viewFinishReason,
    isFullBook,
    fullBookLoading: isFullBook && !activeBook && !loadError,
    fullBookError: isFullBook ? loadError : null,
    fullBookInfo,
    chapterCheckpoint,
    isFinalBookComplete: finalBookComplete,
    finalResultContext:
      isFullBook && basePassage.kind === "book"
        ? `${basePassage.title} · ${chapterCount} chapters · ${fullBookInfo?.percent ?? 100}% complete`
        : "",
    continueChapter,
    restartBook,
  };
}

export type TypingSessionController = ReturnType<typeof useTypingSession>;
