"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpenText,
  ExternalLink,
  Keyboard,
  Library,
  Link2,
  Play,
  Shuffle,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  MechanicalKeyboard,
  type VirtualKeyPayload,
} from "@/components/ui/mechanical-keyboard";
import { Passage } from "@/components/typing/passage";
import { SoundPanel } from "@/components/typing/sound-controls";
import { SourcePanel } from "@/components/typing/source-panel";
import { StatsBar } from "@/components/typing/stats-bar";
import { durationLabel, usePreferences } from "@/hooks/use-keyboard-preferences";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useTypingSession } from "@/hooks/use-typing-session";
import {
  previewKeyboardSound,
  warmUpAudioEngine,
} from "@/lib/keyboard/audio-engine";
import { SiteTabs } from "@/components/ui/site-tabs";
import { resolveBuildModel } from "@/lib/keyboard/build";
import { getKeyboardModel, type KeyboardModelId } from "@/lib/keyboard/models";
import { getSoundPack, type SoundPackId } from "@/lib/keyboard/sound-packs";
import {
  DEFAULT_PASSAGE,
  findBookPassage,
  nextPassage,
  passageAttribution,
  passageWordCount,
  type ArticlePassage,
  type Passage as PassageModel,
} from "@/lib/typing/sources";

const TYPING_INPUT_ID = "typing-input";

type SourceState = {
  passage: PassageModel;
  /** Bumped on every explicit selection so re-picking a source resets the test. */
  nonce: number;
};

export function Workspace() {
  const {
    preferences,
    setKeyboardModel,
    setSoundPack,
    setVolume,
    toggleMuted,
    setDurationSec,
  } = usePreferences();

  const [source, setSource] = useState<SourceState>({
    passage: DEFAULT_PASSAGE,
    nonce: 0,
  });
  const [soundOpen, setSoundOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [keyboardPreference, setKeyboardPreference] = useState<
    "auto" | "shown" | "hidden"
  >("auto");

  const isMobile = useMediaQuery("(max-width: 639px)");
  const isCompactOrTouch = useMediaQuery(
    "(max-width: 1023px), (pointer: coarse)",
  );

  const passage = source.passage;
  // An active Builder build renders in Practice until a preset is picked again.
  const model = useMemo(
    () =>
      preferences.customBuild
        ? resolveBuildModel(preferences.customBuild)
        : getKeyboardModel(preferences.keyboardModel),
    [preferences.customBuild, preferences.keyboardModel],
  );
  const soundPack = getSoundPack(preferences.soundPack);
  const freeMode = preferences.durationSec === "free";

  const typing = useTypingSession({
    basePassage: passage,
    durationSec: preferences.durationSec,
    sourceKey: `${passage.id}:${source.nonce}`,
    autoFocusOnReset: true,
  });

  // Respect the user's explicit toggle; otherwise follow the device: visible on
  // desktop, tucked away by default on touch and narrow screens.
  const showKeyboard =
    keyboardPreference === "shown" ||
    (keyboardPreference === "auto" && !isCompactOrTouch);

  const showKeyboardPreference =
    keyboardPreference === "hidden" ||
    (keyboardPreference === "auto" && !showKeyboard)
      ? "hidden"
      : "shown";

  const toggleKeyboard = useCallback(() => {
    setKeyboardPreference(showKeyboard ? "hidden" : "shown");
  }, [showKeyboard]);

  const selectPassage = useCallback((next: PassageModel) => {
    setSource((current) => ({ passage: next, nonce: current.nonce + 1 }));
  }, []);

  const handleSelectBookExcerpt = useCallback(
    (bookId: string, excerptId: string) => {
      const next = findBookPassage(bookId, excerptId);
      if (next) selectPassage(next);
    },
    [selectPassage],
  );

  const handleSelectFromSheet = useCallback(
    (bookId: string, excerptId: string) => {
      handleSelectBookExcerpt(bookId, excerptId);
      setLibraryOpen(false);
    },
    [handleSelectBookExcerpt],
  );

  const handleExtracted = useCallback(
    (article: ArticlePassage) => {
      selectPassage(article);
      setLibraryOpen(false);
      setSoundOpen(false);
    },
    [selectPassage],
  );

  const handleNext = useCallback(() => {
    selectPassage(nextPassage(source.passage));
  }, [selectPassage, source.passage]);

  const handleRetryLoad = useCallback(() => {
    setSource((current) => ({ ...current, nonce: current.nonce + 1 }));
  }, []);

  const handleModelChange = useCallback(
    (next: KeyboardModelId) => {
      setKeyboardModel(next);
    },
    [setKeyboardModel],
  );

  const handleSoundPackChange = useCallback(
    (next: SoundPackId) => {
      setSoundPack(next);
      // Play the new pack right away so the choice is audible, even when
      // general key sounds are muted.
      previewKeyboardSound(next, preferences.volume);
    },
    [preferences.volume, setSoundPack],
  );

  const handleVolumeCommit = useCallback(
    (volume: number) => {
      previewKeyboardSound(preferences.soundPack, volume);
    },
    [preferences.soundPack],
  );

  const handlePreview = useCallback(() => {
    previewKeyboardSound(preferences.soundPack, preferences.volume);
  }, [preferences.soundPack, preferences.volume]);

  // Clicking keycaps on the 3D keyboard types into the active attempt. It
  // keeps the hidden textarea focused so the attempt never pauses.
  const handleVirtualKey = useCallback(
    (key: VirtualKeyPayload) => {
      if (
        typing.chapterCheckpoint ||
        typing.isFinalBookComplete ||
        typing.viewStatus === "finished" ||
        typing.fullBookLoading ||
        typing.fullBookError
      ) {
        return;
      }
      const current = typing.state.typed.join("");
      let nextValue: string | null = null;

      if (key.code === "Backspace") {
        if (current.length > 0) nextValue = current.slice(0, -1);
      } else if (key.code === "Space") {
        nextValue = `${current} `;
      } else if (key.char !== undefined && key.char.length > 0) {
        const expected = typing.target[current.length];
        const useShift =
          key.shiftChar !== undefined &&
          expected !== undefined &&
          expected === key.shiftChar &&
          expected !== key.char;
        nextValue = `${current}${useShift ? key.shiftChar : key.char}`;
      }

      if (nextValue !== null) {
        if (typing.state.status === "paused") typing.resume();
        typing.handleChange(nextValue);
      }
      window.requestAnimationFrame(() => {
        typing.focusInput();
      });
    },
    [
      typing,
    ],
  );

  // Prime the audio context on the first real gesture, no matter whether the
  // 3D keyboard is on screen.
  useEffect(() => {
    let armed = true;
    const warm = () => {
      if (!armed) return;
      armed = false;
      warmUpAudioEngine();
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
    window.addEventListener("pointerdown", warm, { passive: true });
    window.addEventListener("keydown", warm);
    return () => {
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
  }, []);

  const soundButtonLabel = `${model.name}, ${soundPack.name}${preferences.muted ? ", muted" : ""}`;

  const soundPanel = (
    <SoundPanel
      modelId={preferences.keyboardModel}
      soundPack={preferences.soundPack}
      volume={preferences.volume}
      muted={preferences.muted}
      onModelChange={handleModelChange}
      onSoundPackChange={handleSoundPackChange}
      onVolumeChange={setVolume}
      onVolumeCommit={handleVolumeCommit}
      onToggleMuted={toggleMuted}
      onPreview={handlePreview}
      idPrefix={isMobile ? "sheet-sound" : "pop-sound"}
    />
  );

  const soundIcon = preferences.muted ? (
    <VolumeX className="size-4" aria-hidden="true" />
  ) : (
    <Volume2 className="size-4" aria-hidden="true" />
  );

  const resultContext =
    passage.kind === "book"
      ? `${passage.title} · ${passage.label}`
      : `${passage.title} · ${passage.siteName}`;

  const fullBookInfo = typing.fullBookInfo;
  const finalBook = typing.isFinalBookComplete;
  const bookVariant = typing.isFullBook && typing.chapterCheckpoint?.isFinal;

  return (
    <div className="flex min-h-svh flex-col">
      <header className="glass-chrome sticky top-0 z-30 border-b border-line/60">
        <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-[0.6rem] bg-oxblood font-serif text-xl font-semibold leading-none text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(43,33,25,0.28)]"
            >
              T
            </span>
            <div className="leading-none">
              <p className="font-serif text-[1.35rem] font-semibold tracking-[-0.01em] text-ink">
                Typewright
              </p>
              <p className="mt-1 hidden text-[0.66rem] font-medium uppercase tracking-[0.17em] text-ink-muted sm:block">
                Read it. Type it.
            </p>
            </div>
          </div>

          <SiteTabs className="ml-0.5 self-center sm:ml-3" />

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {isMobile ? (
              <Button
                type="button"
                variant="outline"
                aria-label={`Keyboard and sound: ${soundButtonLabel}`}
                data-testid="sound-button"
                onClick={() => setSoundOpen(true)}
                className="glass-control h-9 gap-1.5 rounded-full px-3 text-[0.8rem] font-medium text-ink"
              >
                {soundIcon}
                <span className="hidden sm:inline">{soundPack.name}</span>
              </Button>
            ) : (
              <Popover open={soundOpen} onOpenChange={setSoundOpen}>
                <PopoverTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      aria-label={`Keyboard and sound: ${soundButtonLabel}`}
                      data-testid="sound-button"
                      className="glass-control h-9 gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
                    />
                  }
                >
                  {soundIcon}
                  <span className="hidden sm:inline">
                    {preferences.muted ? "Muted" : soundPack.name}
                  </span>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  sideOffset={10}
                  className="glass-popover w-[25rem] max-w-[calc(100vw-2rem)] rounded-2xl border-line/80 p-4"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-3 px-0.5">
                    <h2 className="font-serif text-xl font-medium text-ink">
                      Keyboard &amp; sound
                    </h2>
                    <span className="font-mono text-[0.64rem] uppercase tracking-[0.12em] text-ink-soft">
                      10 boards · 7 packs
                    </span>
                  </div>
                  {soundPanel}
                </PopoverContent>
              </Popover>
            )}

            <Button
              type="button"
              variant="outline"
              aria-label="Open library"
              data-testid="library-button"
              onClick={() => setLibraryOpen(true)}
              className="glass-control h-9 gap-1.5 rounded-full px-3 text-[0.8rem] font-medium text-ink lg:hidden"
            >
              <Library className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Library</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1500px] flex-1 items-stretch">
        <aside className="glass-rail hidden w-[19.5rem] shrink-0 border-r border-line/60 lg:block xl:w-[21rem]">
          <div className="sticky top-16 h-[calc(100svh-4rem)]">
            <SourcePanel
              active={passage}
              onSelectBookExcerpt={handleSelectBookExcerpt}
              onExtracted={handleExtracted}
              idPrefix="rail"
            />
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-8 xl:px-14">
          <div className="mx-auto w-full max-w-4xl">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="eyebrow flex items-center gap-1.5">
                  {typing.isFullBook ? (
                    <>
                      <BookOpenText className="size-3.5" aria-hidden="true" />
                      Full book · {durationLabel(preferences.durationSec)} mode
                    </>
                  ) : passage.kind === "book" ? (
                    <>
                      <BookOpenText className="size-3.5" aria-hidden="true" />
                      From the library
                    </>
                  ) : (
                    <>
                      <Link2 className="size-3.5" aria-hidden="true" />
                      {freeMode ? "From the web · Full article" : "From the web"}
                    </>
                  )}
                </p>
                <h1
                  data-testid="passage-title"
                  className="mt-2 font-serif text-[1.9rem] font-medium leading-[1.08] tracking-[-0.015em] text-ink sm:text-[2.35rem]"
                >
                  {passage.title}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-relaxed text-ink-muted">
                  <span>{passageAttribution(passage)}</span>
                  <span
                    aria-hidden="true"
                    className="hidden text-line-strong sm:inline"
                  >
                    ·
                  </span>
                  {typing.isFullBook ? (
                    <span data-testid="full-book-meta">
                      {fullBookInfo
                        ? `Chapter ${fullBookInfo.chapterIndex + 1} of ${fullBookInfo.chapterCount} · ${fullBookInfo.chapterLabel}`
                        : typing.fullBookError
                          ? "Could not open the full text"
                          : "Loading every chapter…"}
                    </span>
                  ) : (
                    <span>
                      {passage.kind === "book"
                        ? passage.label
                        : `${passageWordCount(passage).toLocaleString("en-US")} words${
                            passage.truncated ? ", trimmed to fit" : ""
                          }`}
                    </span>
                  )}
                </p>
                {fullBookInfo && (
                  <div
                    data-testid="full-book-progress"
                    className="mt-3 inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-line/70 bg-paper/60 px-3 py-1.5 text-[0.72rem] text-ink-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
                  >
                    <span className="font-mono text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-oxblood">
                      {fullBookInfo.percent}% typed
                    </span>
                    <span aria-hidden="true" className="text-line-strong">
                      ·
                    </span>
                    <span>
                      {fullBookInfo.chaptersDone} of {fullBookInfo.chapterCount}{" "}
                      chapters done
                    </span>
                    <span aria-hidden="true" className="hidden text-line-strong sm:inline">
                      ·
                    </span>
                    <span className="hidden sm:inline">
                      {fullBookInfo.totalChars.toLocaleString("en-US")}{" "}
                      characters in the whole book
                    </span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                <a
                  href={
                    passage.kind === "book" ? passage.sourceUrl : passage.url
                  }
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={
                    passage.kind === "book"
                      ? `Open ${passage.title} on Project Gutenberg`
                      : `Open the original article at ${passage.siteName}`
                  }
                  title={
                    passage.kind === "book"
                      ? "Open on Project Gutenberg"
                      : "Open the original article"
                  }
                  className="glass-control flex size-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                </a>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleNext}
                  data-testid="another-passage"
                  className="glass-control h-9 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
                >
                  <Shuffle className="size-3.5" aria-hidden="true" />
                  Another passage
                </Button>
              </div>
            </div>

            <StatsBar
              className="mt-7"
              durationSec={preferences.durationSec}
              onDurationChange={setDurationSec}
              stats={typing.stats}
            />

            <Passage
              className="mt-5"
              target={typing.target}
              typed={typing.state.typed}
              status={typing.viewStatus}
              finishReason={typing.viewFinishReason}
              stats={typing.stats}
              durationSec={preferences.durationSec}
              isFocused={typing.isFocused}
              textareaRef={typing.inputRef}
              inputId={TYPING_INPUT_ID}
              onChange={typing.handleChange}
              onFocus={typing.handleFocus}
              onBlur={typing.handleBlur}
              onResume={typing.resume}
              onRestart={finalBook ? typing.restartBook : typing.reset}
              onNext={handleNext}
              resultContext={
                finalBook && typing.finalResultContext
                  ? typing.finalResultContext
                  : resultContext
              }
              nextLabel="Another passage"
              restartLabel={finalBook ? "Start book over" : "Try again"}
              variant={bookVariant ? "book" : "default"}
              checkpoint={typing.chapterCheckpoint}
              onContinueChapter={typing.continueChapter}
              onRestartBook={typing.restartBook}
              loading={typing.fullBookLoading}
              loadError={typing.fullBookError}
              onRetryLoad={handleRetryLoad}
            />

            <div className="mt-4 flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={toggleKeyboard}
                aria-pressed={showKeyboardPreference === "shown"}
                data-testid="keyboard-toggle"
                className="h-9 rounded-full px-3.5 text-[0.8rem] font-medium text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
              >
                <Keyboard className="size-4" aria-hidden="true" />
                {showKeyboardPreference === "shown"
                  ? "Hide keyboard"
                  : "Show keyboard"}
              </Button>
            </div>

            {showKeyboard && (
              <section
                aria-label="Keyboard area"
                data-testid="keyboard-panel"
                className="keyboard-pad glass-pad rounded-[1.6rem] p-2.5 sm:p-3.5"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 sm:px-3">
                  <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-ink-muted">
                    <span className="flex shrink-0 gap-1" aria-hidden="true">
                      {model.swatches.map((swatch) => (
                        <span
                          key={swatch}
                          className="size-2.5 rounded-full border border-black/10"
                          style={{ backgroundColor: swatch }}
                        />
                      ))}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {model.name}
                    </span>
                    <span aria-hidden="true" className="text-line-strong">
                      ·
                    </span>
                    <span className="truncate">{soundPack.name}</span>
                    {preferences.muted && (
                      <span className="hidden shrink-0 text-ink-soft sm:inline">
                        · muted
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handlePreview}
                      disabled={preferences.volume <= 0.002}
                      data-testid="keyboard-preview"
                      className="h-8 rounded-full px-2.5 text-[0.78rem] font-medium text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
                    >
                      <Play className="size-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Hear it</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSoundOpen(true)}
                      data-testid="keyboard-settings"
                      className="h-8 rounded-full px-2.5 text-[0.78rem] font-medium text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
                    >
                      <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Model &amp; sound</span>
                    </Button>
                  </div>
                </div>
                <MechanicalKeyboard
                  model={model}
                  soundPack={preferences.soundPack}
                  volume={preferences.volume}
                  muted={preferences.muted}
                  captureSelector={`#${TYPING_INPUT_ID}`}
                  idleLabel="Press any key..."
                  onVirtualKey={handleVirtualKey}
                />
              </section>
            )}

            <p className="mt-10 text-center text-[0.7rem] leading-relaxed text-ink-soft">
              Nothing you type or paste is saved to a server. Book progress,
              keyboard choices and audio settings stay in this browser.
            </p>
          </div>
        </main>
      </div>

      <Sheet open={libraryOpen} onOpenChange={setLibraryOpen}>
        <SheetContent
          side="left"
          className="glass-sheet w-[90vw] max-w-[22rem] gap-0 border-line/70 p-0 data-[side=left]:sm:max-w-[22rem]"
        >
          <SheetHeader className="border-b border-line/70 px-5 pb-4 pr-12 pt-5">
            <SheetTitle className="font-serif text-2xl font-medium text-ink">
              Library
            </SheetTitle>
            <SheetDescription className="text-ink-muted">
              Pick a public-domain excerpt — or switch to Free mode to type
              every chapter of a whole book.
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-hidden pt-1">
            <SourcePanel
              active={passage}
              onSelectBookExcerpt={handleSelectFromSheet}
              onExtracted={handleExtracted}
              idPrefix="sheet-lib"
              showHeading={false}
            />
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={soundOpen && isMobile} onOpenChange={setSoundOpen}>
        <SheetContent
          side="bottom"
          className="glass-sheet max-h-[90svh] gap-0 overflow-y-auto rounded-t-[1.6rem] border-line/70 p-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="px-5 pb-1 pr-12 pt-5">
            <SheetTitle className="font-serif text-2xl font-medium text-ink">
              Keyboard &amp; sound
            </SheetTitle>
            <SheetDescription className="text-ink-muted">
              Choose a keyboard model, choose a sound pack separately, then set
              the volume.
            </SheetDescription>
          </SheetHeader>
          <div className="px-5 pb-2 pt-3">{soundPanel}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
