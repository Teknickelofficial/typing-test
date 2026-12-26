import { clampTypedValue } from "./text";

export type TestStatus = "idle" | "running" | "paused" | "finished";
export type FinishReason = "time" | "text";

export type TestState = {
  /** Identifies the target + duration this state belongs to. */
  resetKey: string;
  status: TestStatus;
  /** The user's input, one grapheme per entry. */
  typed: string[];
  /** performance.now() when the current running stretch began. */
  activeSince: number | null;
  /** Running time banked before the current stretch. */
  accumulatedMs: number;
  /** Last clock reading. Used to render the live timer. */
  now: number;
  correctKeystrokes: number;
  incorrectKeystrokes: number;
  finishReason: FinishReason | null;
};

export type TestContext = {
  target: string[];
  /** null means Free mode: no clock limit, finish only when the text does. */
  durationMs: number | null;
  resetKey: string;
};

/** Serialisable slice of an attempt, used to resume a long book after reload. */
export type TestResumeSnapshot = {
  typed: string;
  accumulatedMs: number;
  correctKeystrokes: number;
  incorrectKeystrokes: number;
};

export type TestAction =
  | { type: "reset" }
  | { type: "restore"; snapshot: TestResumeSnapshot | null }
  | { type: "input"; value: string; now: number }
  | { type: "tick"; now: number }
  | { type: "pause"; now: number }
  | { type: "resume"; now: number };

export type TestStats = {
  elapsedMs: number;
  remainingMs: number;
  timeLeftSec: number;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  correctChars: number;
  incorrectChars: number;
  typedChars: number;
  progress: number;
};

export function createTestState(resetKey = ""): TestState {
  return {
    resetKey,
    status: "idle",
    typed: [],
    activeSince: null,
    accumulatedMs: 0,
    now: 0,
    correctKeystrokes: 0,
    incorrectKeystrokes: 0,
    finishReason: null,
  };
}

export function getElapsedMs(state: TestState): number {
  if (state.status === "running" && state.activeSince !== null) {
    return state.accumulatedMs + Math.max(0, state.now - state.activeSince);
  }
  return state.accumulatedMs;
}

function finish(state: TestState, reason: FinishReason, elapsed: number): TestState {
  return {
    ...state,
    status: "finished",
    activeSince: null,
    accumulatedMs: elapsed,
    finishReason: reason,
  };
}

/**
 * If the clock has run out while the state is running, return a finished copy.
 * Pure helper so every action can enforce the time limit consistently.
 */
function settle(
  state: TestState,
  context: TestContext,
  now: number,
): TestState {
  if (state.status !== "running" || state.activeSince === null) return state;
  const elapsed = state.accumulatedMs + Math.max(0, now - state.activeSince);
  if (context.durationMs !== null && elapsed >= context.durationMs) {
    return finish({ ...state, now }, "time", context.durationMs);
  }
  return { ...state, now };
}

export function testReducer(
  previousState: TestState,
  action: TestAction,
  context: TestContext,
): TestState {
  // A new target or duration invalidates the old attempt immediately, even
  // before the reset effect has had a chance to run.
  const state =
    previousState.resetKey === context.resetKey
      ? previousState
      : createTestState(context.resetKey);

  switch (action.type) {
    case "reset":
      return createTestState(context.resetKey);

    case "restore": {
      const snapshot = action.snapshot;
      if (!snapshot) return createTestState(context.resetKey);
      const typed = clampTypedValue(snapshot.typed, context.target.length);
      const hasProgress = typed.length > 0;
      return {
        resetKey: context.resetKey,
        // A restored attempt waits for the typist so loading a page never
        // starts the clock behind their back.
        status: hasProgress ? "paused" : "idle",
        typed,
        activeSince: null,
        accumulatedMs: Math.max(0, snapshot.accumulatedMs),
        now: 0,
        correctKeystrokes: Math.max(0, Math.floor(snapshot.correctKeystrokes)),
        incorrectKeystrokes: Math.max(0, Math.floor(snapshot.incorrectKeystrokes)),
        finishReason: null,
      };
    }

    case "tick": {
      if (state.status !== "running") return state;
      return settle(state, context, action.now);
    }

    case "pause": {
      const current = settle(state, context, action.now);
      if (current.status !== "running" || current.activeSince === null) {
        return current;
      }
      const elapsed = current.accumulatedMs + Math.max(0, action.now - current.activeSince);
      return {
        ...current,
        status: "paused",
        accumulatedMs: elapsed,
        activeSince: null,
        now: action.now,
      };
    }

    case "resume": {
      if (state.status !== "paused") return state;
      return {
        ...state,
        status: "running",
        activeSince: action.now,
        now: action.now,
      };
    }

    case "input": {
      // Typing after the clock has run out must not alter the result.
      const current = settle(state, context, action.now);
      if (current.status === "finished" || current.status === "paused") {
        return current;
      }

      const next = clampTypedValue(action.value, context.target.length);
      if (next.length === current.typed.length && next.every((char, i) => char === current.typed[i])) {
        return current;
      }

      // Only characters at or after the shared prefix were added or replaced.
      // Deleting characters is free and does not affect accuracy.
      let prefix = 0;
      while (
        prefix < current.typed.length &&
        prefix < next.length &&
        current.typed[prefix] === next[prefix]
      ) {
        prefix++;
      }

      let correctKeystrokes = current.correctKeystrokes;
      let incorrectKeystrokes = current.incorrectKeystrokes;
      for (let i = prefix; i < next.length; i++) {
        if (next[i] === context.target[i]) correctKeystrokes++;
        else incorrectKeystrokes++;
      }

      let status = current.status;
      let activeSince = current.activeSince;
      let started = current;
      if (status === "idle" && next.length > 0) {
        status = "running";
        activeSince = action.now;
        started = { ...current, now: action.now };
      }

      const updated: TestState = {
        ...started,
        status,
        typed: next,
        activeSince,
        correctKeystrokes,
        incorrectKeystrokes,
        now: action.now,
      };

      if (next.length >= context.target.length) {
        const elapsed =
          updated.accumulatedMs +
          (updated.activeSince !== null ? Math.max(0, action.now - updated.activeSince) : 0);
        return finish(updated, "text", elapsed);
      }

      return updated;
    }
  }
}

export function computeStats(
  state: TestState,
  target: string[],
  durationMs: number | null,
): TestStats {
  let correctChars = 0;
  for (let i = 0; i < state.typed.length; i++) {
    if (state.typed[i] === target[i]) correctChars++;
  }
  const typedChars = state.typed.length;
  const incorrectChars = typedChars - correctChars;
  const elapsedMs = getElapsedMs(state);
  const minutes = Math.max(elapsedMs, 1) / 60_000;
  const totalKeystrokes = state.correctKeystrokes + state.incorrectKeystrokes;
  const accuracy =
    totalKeystrokes === 0
      ? 100
      : (state.correctKeystrokes / totalKeystrokes) * 100;
  const timed = durationMs !== null;
  const remainingMs = timed ? Math.max(0, durationMs - elapsedMs) : 0;
  const hasTime = elapsedMs > 0;
  // Timed tests fill the bar with the clock. Free mode has no clock to fill,
  // so progress follows the text instead.
  const progress = timed
    ? Math.min(1, elapsedMs / Math.max(1, durationMs))
    : target.length === 0
      ? 1
      : Math.min(1, typedChars / target.length);

  return {
    elapsedMs,
    remainingMs,
    timeLeftSec: Math.ceil(remainingMs / 1000),
    netWpm: hasTime ? Math.round(correctChars / 5 / minutes) : 0,
    // Raw speed counts every character keystroke, including mistakes that were
    // later erased, so corrections never hide the work they cost.
    rawWpm: hasTime ? Math.round(totalKeystrokes / 5 / minutes) : 0,
    accuracy: Math.round(accuracy * 10) / 10,
    correctChars,
    incorrectChars,
    typedChars,
    progress,
  };
}
