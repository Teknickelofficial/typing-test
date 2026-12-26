import { describe, expect, it } from "vitest";
import {
  computeStats,
  createTestState,
  testReducer,
  type TestAction,
  type TestContext,
} from "@/lib/typing/engine";
import { splitGraphemes } from "@/lib/typing/text";

function freeContext(targetText: string, resetKey = "free"): TestContext {
  return { target: splitGraphemes(targetText), durationMs: null, resetKey };
}

function run(actions: TestAction[], context: TestContext) {
  return actions.reduce(
    (state, action) => testReducer(state, action, context),
    createTestState(context.resetKey),
  );
}

describe("Free mode in the typing engine", () => {
  const context = freeContext("hello world");

  it("never finishes on the clock, however long the user takes", () => {
    const state = run(
      [
        { type: "input", value: "hello", now: 0 },
        { type: "tick", now: 10 * 60 * 60 * 1000 },
        { type: "input", value: "hello ", now: 10 * 60 * 60 * 1000 + 50 },
      ],
      context,
    );
    expect(state.status).toBe("running");
    expect(state.finishReason).toBeNull();
    expect(state.typed).toEqual(splitGraphemes("hello "));

    const stats = computeStats(state, context.target, null);
    expect(stats.remainingMs).toBe(0);
    expect(stats.timeLeftSec).toBe(0);
    // Progress follows the typed text rather than a clock.
    expect(stats.progress).toBeCloseTo(6 / 11, 5);
    // Five correct characters in one hour is 5 / 5 / 60 WPM, rounded to 0.
    expect(stats.netWpm).toBe(0);
    expect(stats.typedChars).toBe(6);
  });

  it("finishes only when the entire text has been typed", () => {
    const state = run(
      [
        { type: "input", value: "hello", now: 0 },
        { type: "tick", now: 5_000 },
        { type: "input", value: "hello world", now: 60_000 },
      ],
      context,
    );
    expect(state.status).toBe("finished");
    expect(state.finishReason).toBe("text");
    expect(state.accumulatedMs).toBe(60_000);

    const stats = computeStats(state, context.target, null);
    expect(stats.elapsedMs).toBe(60_000);
    expect(stats.progress).toBe(1);
    // 11 correct characters in one minute = 11 / 5 = 2.2 WPM.
    expect(stats.netWpm).toBe(2);
    expect(stats.accuracy).toBe(100);
  });

  it("reports live net WPM, raw WPM, accuracy and elapsed time while typing", () => {
    const state = run(
      [
        { type: "input", value: "hex", now: 1_000 },
        { type: "tick", now: 6_000 },
        { type: "input", value: "he", now: 6_100 },
        { type: "input", value: "hel", now: 6_200 },
      ],
      freeContext("hello world"),
    );
    const stats = computeStats(state, context.target, null);
    expect(stats.elapsedMs).toBe(5_200);
    // h, e, l correct; x wrong but erased. 3 correct chars in 5.2s.
    expect(stats.netWpm).toBe(7);
    // 4 keystrokes in 5.2s = 4 / 5 / (5.2 / 60) = 9.23 -> 9.
    expect(stats.rawWpm).toBe(9);
    expect(stats.accuracy).toBe(75);
  });

  it("paused free sessions do not accrue time", () => {
    const paused = run(
      [
        { type: "input", value: "hel", now: 1_000 },
        { type: "pause", now: 2_000 },
        { type: "tick", now: 100_000 },
        { type: "resume", now: 200_000 },
        { type: "input", value: "hell", now: 201_000 },
        { type: "tick", now: 203_000 },
      ],
      context,
    );
    expect(paused.status).toBe("running");
    expect(computeStats(paused, context.target, null).elapsedMs).toBe(4_000);
  });
});

describe("restoring a saved attempt", () => {
  const context = freeContext("hello world");

  it("restores typed text and stats paused, waiting for the typist", () => {
    const restored = testReducer(
      createTestState("stale"),
      {
        type: "restore",
        snapshot: {
          typed: "helo",
          accumulatedMs: 12_000,
          correctKeystrokes: 3,
          incorrectKeystrokes: 1,
        },
      },
      context,
    );
    expect(restored.status).toBe("paused");
    expect(restored.typed).toEqual(splitGraphemes("helo"));
    expect(restored.accumulatedMs).toBe(12_000);
    expect(restored.correctKeystrokes).toBe(3);
    expect(restored.incorrectKeystrokes).toBe(1);

    // Time never advances while a restored snapshot is paused.
    const ticked = testReducer(restored, { type: "tick", now: 999_999 }, context);
    expect(computeStats(ticked, context.target, null).elapsedMs).toBe(12_000);

    // Typing is ignored until resumed.
    const ignored = testReducer(
      restored,
      { type: "input", value: "hello", now: 999_999 },
      context,
    );
    expect(ignored.typed).toEqual(splitGraphemes("helo"));

    const resumed = testReducer(restored, { type: "resume", now: 50_000 }, context);
    expect(resumed.status).toBe("running");
    const continued = testReducer(
      resumed,
      { type: "input", value: "hello world", now: 53_000 },
      context,
    );
    expect(continued.status).toBe("finished");
    expect(continued.finishReason).toBe("text");
    expect(continued.accumulatedMs).toBe(15_000);
  });

  it("treats a null snapshot as a clean attempt", () => {
    const restored = testReducer(
      createTestState("free"),
      { type: "restore", snapshot: null },
      freeContext("hello"),
    );
    expect(restored.status).toBe("idle");
    expect(restored.typed).toEqual([]);
    expect(restored.accumulatedMs).toBe(0);
  });

  it("clamps restored text to the current target length", () => {
    const restored = testReducer(
      createTestState("free"),
      {
        type: "restore",
        snapshot: {
          typed: "hello world!!!",
          accumulatedMs: 1_000,
          correctKeystrokes: 11,
          incorrectKeystrokes: 0,
        },
      },
      context,
    );
    expect(restored.typed).toEqual(splitGraphemes("hello world"));
  });
});
