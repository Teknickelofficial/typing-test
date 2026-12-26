"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type RefObject,
} from "react";
import {
  ArrowRight,
  BookOpenText,
  LoaderCircle,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TestDurationSec } from "@/hooks/use-keyboard-preferences";
import type { TestStats, TestStatus, FinishReason } from "@/lib/typing/engine";
import { cn } from "@/lib/utils";

export type ChapterCheckpointView = {
  chapterIndex: number;
  chapterCount: number;
  chapterLabel: string;
  hasNext: boolean;
  isFinal: boolean;
  chapterStats: TestStats;
  overallStats: TestStats;
  nextLabel?: string;
};

type PassageProps = {
  target: string[];
  typed: string[];
  status: TestStatus;
  finishReason: FinishReason | null;
  stats: TestStats;
  durationSec: TestDurationSec;
  isFocused: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  inputId: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onResume: () => void;
  onRestart: () => void;
  onNext: () => void;
  /** Title + label line shown on the results screen. */
  resultContext: string;
  nextLabel?: string;
  restartLabel?: string;
  /** Whole-book completion changes the results wording. */
  variant?: "default" | "book";
  /** Between-chapter summary in a Free full-book session. */
  checkpoint?: ChapterCheckpointView | null;
  onContinueChapter?: () => void;
  onRestartBook?: () => void;
  loading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  className?: string;
};

const BLOCKED_INPUT_TYPES = new Set([
  "insertFromPaste",
  "insertFromPasteAsQuotation",
  "insertFromDrop",
  "insertFromYank",
]);

function formatAccuracy(accuracy: number): string {
  const rounded = Math.round(accuracy * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

function formatResultDuration(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  }
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  return `${(Math.max(elapsedMs, 100) / 1000).toFixed(1)}s`;
}

function StatRow({ stats }: { stats: TestStats }) {
  return (
    <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line/80 pt-6 sm:gap-8">
      <div>
        <dt className="eyebrow">Net WPM</dt>
        <dd
          data-testid="result-wpm"
          className="mt-1.5 font-serif text-5xl font-medium leading-none tracking-[-0.02em] text-oxblood sm:text-6xl"
        >
          {stats.netWpm}
        </dd>
      </div>
      <div>
        <dt className="eyebrow">Accuracy</dt>
        <dd
          data-testid="result-accuracy"
          className="mt-1.5 font-serif text-4xl leading-none tracking-[-0.01em] text-ink sm:text-5xl"
        >
          {formatAccuracy(stats.accuracy)}
        </dd>
      </div>
      <div>
        <dt className="eyebrow">Raw WPM</dt>
        <dd
          data-testid="result-raw"
          className="mt-1.5 font-serif text-4xl leading-none tracking-[-0.01em] text-ink sm:text-5xl"
        >
          {stats.rawWpm}
        </dd>
      </div>
    </dl>
  );
}

type ResultsProps = {
  stats: TestStats;
  finishReason: FinishReason | null;
  durationSec: TestDurationSec;
  resultContext: string;
  nextLabel: string;
  restartLabel: string;
  variant: "default" | "book";
  onRestart: () => void;
  onNext: () => void;
};

function Results({
  stats,
  finishReason,
  durationSec,
  resultContext,
  nextLabel,
  restartLabel,
  variant,
  onRestart,
  onNext,
}: ResultsProps) {
  const ranOutOfTime = finishReason === "time";
  const wholeBook = variant === "book";
  const timeLabel = ranOutOfTime
    ? `${durationSec}s`
    : formatResultDuration(stats.elapsedMs);

  return (
    <div
      className="px-5 pb-6 pt-10 sm:px-9 sm:pb-8 sm:pt-12 lg:px-12"
      data-testid="results"
      data-variant={variant}
    >
      <div role="status" aria-live="polite">
        <p className="eyebrow">
          {ranOutOfTime
            ? "Time’s up"
            : wholeBook
              ? "Book complete"
              : "Passage complete"}
        </p>
        <h2 className="mt-2 font-serif text-3xl font-medium tracking-[-0.01em] text-ink sm:text-4xl">
          {ranOutOfTime
            ? "The clock ran out."
            : wholeBook
              ? "The whole book, typed."
              : "You typed every word."}
        </h2>
        <p className="mt-1.5 text-sm text-ink-muted">{resultContext}</p>
      </div>

      <StatRow stats={stats} />

      <p className="mt-5 font-mono text-[0.7rem] uppercase tracking-[0.08em] text-ink-muted">
        {stats.correctChars.toLocaleString("en-US")} correct ·{" "}
        {stats.incorrectChars.toLocaleString("en-US")} incorrect · {timeLabel}
      </p>

      <div className="mt-7 flex flex-wrap items-center gap-2.5">
        <Button
          onClick={onRestart}
          data-testid="try-again"
          className="h-10 rounded-full bg-oxblood px-5 text-primary-foreground hover:bg-oxblood-deep"
        >
          <RotateCcw className="size-3.5" />
          {restartLabel}
        </Button>
        <Button
          variant="outline"
          onClick={onNext}
          data-testid="next-passage"
          className="h-10 rounded-full border-line-strong bg-paper px-5 text-ink hover:bg-ink/[0.045]"
        >
          <Shuffle className="size-3.5" />
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}

function Checkpoint({
  checkpoint,
  onContinue,
  onRestartBook,
  inputId,
}: {
  checkpoint: ChapterCheckpointView;
  onContinue: () => void;
  onRestartBook: () => void;
  inputId: string;
}) {
  const chapterNumber = checkpoint.chapterIndex + 1;
  const total = checkpoint.chapterCount;
  const percent = Math.round(checkpoint.overallStats.progress * 100);
  const chapterTime = formatResultDuration(checkpoint.chapterStats.elapsedMs);
  const overallTime = formatResultDuration(checkpoint.overallStats.elapsedMs);

  return (
    <div
      className="px-5 pb-6 pt-10 sm:px-9 sm:pb-8 sm:pt-12 lg:px-12"
      data-testid="chapter-checkpoint"
    >
      <div role="status" aria-live="polite">
        <p className="eyebrow flex items-center gap-1.5">
          <BookOpenText className="size-3.5" aria-hidden="true" />
          Chapter {chapterNumber} of {total} complete
        </p>
        <h2 className="mt-2 font-serif text-3xl font-medium leading-tight tracking-[-0.01em] text-ink sm:text-4xl">
          {checkpoint.chapterLabel}
        </h2>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
          This chapter of {total} is done. Your place is saved — continue to
          the next chapter whenever you are ready, or come back later.
        </p>
      </div>

      <StatRow stats={checkpoint.chapterStats} />

      <p className="mt-5 font-mono text-[0.7rem] uppercase tracking-[0.08em] text-ink-muted">
        This chapter · {checkpoint.chapterStats.correctChars.toLocaleString("en-US")}{" "}
        correct · {chapterTime}
      </p>

      <div className="mt-7 rounded-2xl border border-line/80 bg-desk/45 p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="eyebrow">Book so far</p>
          <span
            data-testid="checkpoint-progress"
            className="font-mono text-xs tabular-nums text-ink-muted"
          >
            {chapterNumber}/{total} chapters · {percent}%
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.08]">
          <div
            className="h-full rounded-full bg-oxblood transition-[width] duration-300"
            style={{ width: `${Math.max(2, percent)}%` }}
          />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-ink-muted">
              Net WPM
            </dt>
            <dd className="mt-1 font-mono text-lg tabular-nums text-ink">
              {checkpoint.overallStats.netWpm}
            </dd>
          </div>
          <div>
            <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-ink-muted">
              Accuracy
            </dt>
            <dd className="mt-1 font-mono text-lg tabular-nums text-ink">
              {formatAccuracy(checkpoint.overallStats.accuracy)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-ink-muted">
              Active time
            </dt>
            <dd className="mt-1 font-mono text-lg tabular-nums text-ink">
              {overallTime}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2.5">
        <Button
          onClick={onContinue}
          data-testid="continue-chapter"
          className="h-10 max-w-full rounded-full bg-oxblood px-5 text-primary-foreground hover:bg-oxblood-deep"
        >
          <ArrowRight className="size-3.5 shrink-0" />
          <span className="truncate">
            Continue{checkpoint.nextLabel ? `: ${checkpoint.nextLabel}` : ""}
          </span>
        </Button>
        <Button
          variant="outline"
          onClick={onRestartBook}
          data-testid="restart-book"
          className="h-10 rounded-full border-line-strong bg-paper px-5 text-ink hover:bg-ink/[0.045]"
        >
          <RotateCcw className="size-3.5" />
          Start book over
        </Button>
      </div>
      <p className="sr-only" id={`${inputId}-checkpoint-hint`}>
        Press Enter to continue to the next chapter.
      </p>
    </div>
  );
}

export function Passage({
  target,
  typed,
  status,
  finishReason,
  stats,
  durationSec,
  isFocused,
  textareaRef,
  inputId,
  onChange,
  onFocus,
  onBlur,
  onResume,
  onRestart,
  onNext,
  resultContext,
  nextLabel = "Another passage",
  restartLabel = "Try again",
  variant = "default",
  checkpoint = null,
  onContinueChapter,
  onRestartBook,
  loading = false,
  loadError = null,
  onRetryLoad,
  className,
}: PassageProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const instructionsId = `${inputId}-instructions`;
  const typedCount = typed.length;
  const finished = status === "finished";
  const running = status === "running";
  const bookMode = variant === "book";

  // Keep the caret around the second visible line as the passage scrolls.
  useEffect(() => {
    const scroller = scrollRef.current;
    const text = textRef.current;
    if (!scroller || !text || finished || checkpoint) return;

    if (typedCount === 0) {
      scroller.scrollTop = 0;
      return;
    }

    const caret = text.querySelector<HTMLElement>("[data-caret]");
    if (!caret) return;
    const computed = window.getComputedStyle(text);
    const lineHeight = parseFloat(computed.lineHeight) || 44;
    const caretTop = caret.offsetTop;
    const lineIndex = Math.max(0, Math.floor((caretTop + 2) / lineHeight));
    const desired = Math.max(0, lineIndex - 1) * lineHeight;
    if (Math.abs(scroller.scrollTop - desired) < 1) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    scroller.scrollTo({
      top: desired,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [typedCount, finished, target, checkpoint]);

  // Enter advances past a chapter checkpoint in a full-book session.
  useEffect(() => {
    if (!checkpoint || checkpoint.isFinal || !onContinueChapter) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const active = document.activeElement;
      if (active instanceof HTMLButtonElement || active instanceof HTMLAnchorElement) {
        return;
      }
      event.preventDefault();
      onContinueChapter();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [checkpoint, onContinueChapter]);

  const blockPaste = useCallback((event: ClipboardEvent<HTMLTextAreaElement>) => {
    event.preventDefault();
  }, []);

  const blockDrop = useCallback(
    (event: DragEvent<HTMLTextAreaElement>) => {
      event.preventDefault();
    },
    [],
  );

  const blockPasteInput = useCallback(
    (event: FormEvent<HTMLTextAreaElement>) => {
      const native = event.nativeEvent as InputEvent;
      if (native.inputType && BLOCKED_INPUT_TYPES.has(native.inputType)) {
        event.preventDefault();
      }
    },
    [],
  );

  const showCheckpoint = checkpoint !== null && !checkpoint.isFinal && !loading;
  const showResults = finished && !loading && !loadError && !showCheckpoint;
  const showPlaceholder = loading || !!loadError;
  const progressPercent = showCheckpoint
    ? Math.min(100, Math.max(2, checkpoint.overallStats.progress * 100))
    : finished
      ? 100
      : status === "idle"
        ? 0
        : Math.min(100, Math.max(2, stats.progress * 100));

  return (
    <section
      aria-label="Typing passage"
      data-book-mode={bookMode ? "true" : undefined}
      className={cn(
        "relative overflow-hidden rounded-[1.4rem] border border-line bg-paper",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_22px_44px_-28px_rgba(63,43,24,0.4),0_2px_6px_-2px_rgba(63,43,24,0.1)]",
        className,
      )}
    >
      <div
        className="absolute inset-x-0 top-0 z-10 h-[3px] bg-ink/[0.06]"
        aria-hidden="true"
      >
        <div
          data-testid="progress-bar"
          className="h-full rounded-r-full bg-oxblood transition-[width] duration-150 ease-linear"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute left-8 top-0 z-10 h-6 w-3 bg-oxblood sm:left-10 sm:h-7 sm:w-3.5"
        style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 70%, 0 100%)" }}
      />

      {showPlaceholder ? (
        <div
          className="flex min-h-[21rem] flex-col items-center justify-center gap-3 px-6 py-14 text-center"
          data-testid={loadError ? "full-book-error" : "full-book-loading"}
          role={loadError ? "alert" : "status"}
        >
          {loadError ? (
            <>
              <span className="flex size-11 items-center justify-center rounded-full border border-line bg-desk/60 text-oxblood">
                <BookOpenText className="size-5" aria-hidden="true" />
              </span>
              <p className="font-serif text-2xl text-ink">
                The book could not be opened.
              </p>
              <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
                {loadError} Check your connection and try loading it again.
              </p>
              {onRetryLoad && (
                <Button
                  type="button"
                  onClick={onRetryLoad}
                  className="mt-2 h-9 rounded-full bg-oxblood px-5 text-primary-foreground hover:bg-oxblood-deep"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Try again
                </Button>
              )}
            </>
          ) : (
            <>
              <LoaderCircle
                className="size-6 animate-spin text-oxblood motion-reduce:animate-none"
                aria-hidden="true"
              />
              <p className="font-serif text-2xl text-ink">
                Opening the full book…
              </p>
              <p className="max-w-sm text-sm leading-relaxed text-ink-muted">
                Loading every chapter. Your saved place will be waiting.
              </p>
            </>
          )}
        </div>
      ) : showCheckpoint ? (
        <Checkpoint
          checkpoint={checkpoint}
          onContinue={onContinueChapter ?? onNext}
          onRestartBook={onRestartBook ?? onRestart}
          inputId={inputId}
        />
      ) : showResults ? (
        <Results
          stats={stats}
          finishReason={finishReason}
          durationSec={durationSec}
          resultContext={resultContext}
          nextLabel={nextLabel}
          restartLabel={restartLabel}
          variant={variant}
          onRestart={onRestart}
          onNext={onNext}
        />
      ) : (
        <div className="px-5 pb-5 pt-9 sm:px-9 sm:pb-7 sm:pt-11 lg:px-12 lg:pb-8 lg:pt-12">
          <div className="relative">
            <div
              ref={scrollRef}
              className="passage-viewport"
              aria-hidden="true"
              data-testid="passage-viewport"
            >
              <div ref={textRef} className="passage-inner">
                {target.map((char, index) => {
                  const state: "pending" | "correct" | "incorrect" =
                    index < typedCount
                      ? typed[index] === char
                        ? "correct"
                        : "incorrect"
                      : "pending";
                  const isCurrent = index === typedCount;
                  return (
                    <span
                      key={index}
                      data-state={state}
                      data-caret={isCurrent ? "true" : undefined}
                      data-blink={
                        isCurrent && !running ? "true" : undefined
                      }
                      className={cn("type-char", isCurrent && "type-caret")}
                    >
                      {char}
                    </span>
                  );
                })}
              </div>
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-paper via-paper/80 to-transparent"
            />

            <textarea
              ref={textareaRef}
              id={inputId}
              data-testid="typing-input"
              aria-label="Typing area. Type the passage shown above."
              aria-describedby={instructionsId}
              className="absolute inset-0 z-10 h-full w-full cursor-text resize-none overflow-hidden border-0 bg-transparent p-0 text-transparent opacity-0 outline-none"
              style={{ caretColor: "transparent", fontSize: "16px" }}
              value={typed.join("")}
              onChange={(event) => onChange(event.target.value)}
              onFocus={onFocus}
              onBlur={onBlur}
              onPaste={blockPaste}
              onDrop={blockDrop}
              onDragOver={blockDrop}
              onBeforeInput={blockPasteInput}
              readOnly={status === "paused"}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              rows={1}
            />

            {status === "paused" && (
              <div
                data-testid="pause-overlay"
                className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 rounded-xl bg-paper/90 px-4 text-center backdrop-blur-[3px]"
              >
                <span className="mb-1 flex size-10 items-center justify-center rounded-full border border-line bg-paper text-oxblood shadow-sm">
                  <Pause className="size-4" aria-hidden="true" />
                </span>
                <p className="font-serif text-2xl text-ink">Paused</p>
                <p className="text-sm text-ink-muted">
                  The clock stops while you’re away.
                </p>
                <Button
                  onClick={onResume}
                  data-testid="resume-button"
                  className="mt-2 h-9 rounded-full bg-oxblood px-5 text-primary-foreground hover:bg-oxblood-deep"
                >
                  <Play className="size-3.5" />
                  Keep typing
                </Button>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 text-xs leading-relaxed text-ink-muted">
            {status === "idle" && !isFocused ? (
              <p className="flex items-center gap-1.5 font-medium text-oxblood">
                <MousePointerClick className="size-3.5 shrink-0" aria-hidden="true" />
                Click the passage, then start typing.
              </p>
            ) : (
              <p id={instructionsId}>
                The timer starts with your first keystroke. Tab away to pause;
                backspace fixes mistakes.
              </p>
            )}
            <span
              className="hidden shrink-0 font-mono text-[0.7rem] tabular-nums text-ink-muted sm:inline"
              aria-hidden="true"
            >
              {typedCount}/{target.length}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
