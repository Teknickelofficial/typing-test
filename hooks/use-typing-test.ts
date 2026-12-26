"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  computeStats,
  createTestState,
  testReducer,
  type TestAction,
  type TestContext,
  type TestResumeSnapshot,
} from "@/lib/typing/engine";
import { normalizeTypingText, splitGraphemes } from "@/lib/typing/text";
import type { TestDurationSec } from "./use-keyboard-preferences";

export type UseTypingTestOptions = {
  targetText: string;
  durationSec: TestDurationSec;
  /** Changes whenever the target or another reset-worthy setting changes. */
  sourceKey: string;
  autoFocusOnReset?: boolean;
};

export function useTypingTest({
  targetText,
  durationSec,
  sourceKey,
  autoFocusOnReset = false,
}: UseTypingTestOptions) {
  const normalized = useMemo(() => normalizeTypingText(targetText), [targetText]);
  const target = useMemo(() => splitGraphemes(normalized), [normalized]);
  const durationMs = durationSec === "free" ? null : durationSec * 1000;
  const resetKey = `${sourceKey}|${durationSec}|${normalized.length}|${normalized.slice(0, 32)}`;

  const context = useMemo<TestContext>(
    () => ({ target, durationMs, resetKey }),
    [target, durationMs, resetKey],
  );

  const reducer = useCallback(
    (state: ReturnType<typeof createTestState>, action: TestAction) =>
      testReducer(state, action, context),
    [context],
  );

  const [rawState, dispatch] = useReducer(reducer, resetKey, createTestState);
  const state = useMemo(
    () => (rawState.resetKey === resetKey ? rawState : createTestState(resetKey)),
    [rawState, resetKey],
  );
  const stateRef = useRef(state);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  const stats = useMemo(
    () => computeStats(state, target, durationMs),
    [state, target, durationMs],
  );

  // Keep the latest state reachable from window/document event handlers.
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // A new target or duration is a new attempt. The reducer also guards this
  // synchronously; this effect clears the remaining UI concerns.
  useEffect(() => {
    dispatch({ type: "reset" });
  }, [resetKey]);

  // Focus the typing field for a new attempt on mouse/trackpad devices. Touch
  // devices wait for a tap so the soft keyboard does not pop up on page load.
  useEffect(() => {
    if (!autoFocusOnReset) return;
    if (
      typeof window === "undefined" ||
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [resetKey, autoFocusOnReset]);

  // Drive the live clock only while a test is actually running.
  useEffect(() => {
    if (state.status !== "running") return;
    const id = window.setInterval(() => {
      dispatch({ type: "tick", now: performance.now() });
    }, 50);
    return () => window.clearInterval(id);
  }, [state.status]);

  // Leaving the tab pauses rather than penalising the typist.
  useEffect(() => {
    const pause = () => {
      if (stateRef.current.status === "running") {
        dispatch({ type: "pause", now: performance.now() });
      }
    };
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const focusInput = useCallback(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: "reset" });
    setIsFocused(false);
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const resume = useCallback(() => {
    dispatch({ type: "resume", now: performance.now() });
    window.requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
  }, []);

  /**
   * Restores a paused attempt (or starts clean when snapshot is null). Used by
   * the full-book session after reload; the clock waits for Keep typing.
   */
  const restore = useCallback((snapshot: TestResumeSnapshot | null) => {
    dispatch({ type: "restore", snapshot });
    setIsFocused(false);
  }, []);

  const handleChange = useCallback((value: string) => {
    const now =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    dispatch({ type: "input", value, now });
  }, []);

  const handleFocus = useCallback(() => {
    setIsFocused(true);
  }, []);

  const handleBlur = useCallback(() => {
    setIsFocused(false);
    if (stateRef.current.status === "running") {
      const now =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      dispatch({ type: "pause", now });
    }
  }, []);

  const pause = useCallback(() => {
    if (stateRef.current.status === "running") {
      dispatch({ type: "pause", now: performance.now() });
    }
  }, []);

  return {
    state,
    stats,
    target,
    normalizedTarget: normalized,
    inputRef,
    isFocused,
    reset,
    resume,
    restore,
    pause,
    focusInput,
    handleChange,
    handleFocus,
    handleBlur,
    resetKey,
    durationMs,
  };
}

export type TypingTestController = ReturnType<typeof useTypingTest>;
