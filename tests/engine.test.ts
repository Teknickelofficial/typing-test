import { describe, expect, it } from "vitest";
import {
  computeStats,
  createTestState,
  testReducer,
  type TestAction,
  type TestContext,
} from "@/lib/typing/engine";
import { splitGraphemes } from "@/lib/typing/text";

function makeContext(targetText: string, durationMs = 10_000, resetKey = "test"): TestContext {
  return { target: splitGraphemes(targetText), durationMs, resetKey };
}

function run(actions: TestAction[], context: TestContext) {
  return actions.reduce(
    (state, action) => testReducer(state, action, context),
    createTestState(context.resetKey),
  );
}

describe("typing test reducer", () => {
  const context = makeContext("hello world", 10_000);

  it("starts idle and begins on the first typed character", () => {
    const idle = createTestState("test");
    expect(idle.status).toBe("idle");

    const running = testReducer(
      idle,
      { type: "input", value: "h", now: 1_000 },
      context,
    );
    expect(running.status).toBe("running");
    expect(running.activeSince).toBe(1_000);
    expect(running.typed).toEqual(["h"]);
  });

  it("computes net and raw WPM from elapsed time", () => {
    const state = run(
      [
        { type: "input", value: "hello", now: 1_000 },
        { type: "tick", now: 6_000 },
      ],
      context,
    );
    const stats = computeStats(state, context.target, context.durationMs);
    // 5 correct characters = 1 word in 5 seconds = 12 WPM.
    expect(stats.elapsedMs).toBe(5_000);
    expect(stats.netWpm).toBe(12);
    expect(stats.rawWpm).toBe(12);
    expect(stats.accuracy).toBe(100);
    expect(stats.timeLeftSec).toBe(5);
  });

  it("counts keystroke accuracy so fixing a mistake does not erase it", () => {
    const state = run(
      [
        { type: "input", value: "hex", now: 0 },
        { type: "tick", now: 2_000 },
        { type: "input", value: "he", now: 2_100 },
        { type: "input", value: "hel", now: 2_200 },
        { type: "tick", now: 5_000 },
      ],
      context,
    );
    const stats = computeStats(state, context.target, context.durationMs);
    expect(state.typed).toEqual(["h", "e", "l"]);
    // h and e were correct, x was wrong, l was correct: 3 of 4 keystrokes.
    expect(state.correctKeystrokes).toBe(3);
    expect(state.incorrectKeystrokes).toBe(1);
    expect(stats.accuracy).toBe(75);
    expect(stats.netWpm).toBe(7);
    // Three correct plus one mistaken keystroke in five seconds.
    expect(stats.rawWpm).toBe(10);
  });

  it("finishes when the clock runs out and ignores later input", () => {
    const running = run([{ type: "input", value: "hello", now: 0 }], context);
    const finished = testReducer(running, { type: "tick", now: 10_500 }, context);
    expect(finished.status).toBe("finished");
    expect(finished.finishReason).toBe("time");
    expect(finished.accumulatedMs).toBe(10_000);

    const after = testReducer(
      finished,
      { type: "input", value: "hello world", now: 10_600 },
      context,
    );
    expect(after.typed).toEqual(["h", "e", "l", "l", "o"]);
    const stats = computeStats(after, context.target, context.durationMs);
    expect(stats.remainingMs).toBe(0);
    expect(stats.timeLeftSec).toBe(0);
  });

  it("settles the clock before applying an input that arrives after time is up", () => {
    const running = run([{ type: "input", value: "hello", now: 0 }], context);
    const state = testReducer(
      running,
      { type: "input", value: "hello world", now: 12_000 },
      context,
    );
    expect(state.status).toBe("finished");
    expect(state.finishReason).toBe("time");
    expect(state.typed).toEqual(["h", "e", "l", "l", "o"]);
  });

  it("finishes early when the whole passage has been typed", () => {
    const state = run(
      [
        { type: "input", value: "hello world", now: 1_000 },
      ],
      makeContext("hi", 10_000),
    );
    expect(state.status).toBe("finished");
    expect(state.finishReason).toBe("text");
    expect(state.accumulatedMs).toBe(0);
  });

  it("pauses without counting paused time and resumes from the same point", () => {
    const paused = run(
      [
        { type: "input", value: "hel", now: 1_000 },
        { type: "pause", now: 3_000 },
        { type: "tick", now: 8_000 },
      ],
      context,
    );
    expect(paused.status).toBe("paused");
    expect(paused.accumulatedMs).toBe(2_000);

    const ignored = testReducer(
      paused,
      { type: "input", value: "hello", now: 9_000 },
      context,
    );
    expect(ignored.typed).toEqual(["h", "e", "l"]);

    const resumed = run(
      [
        { type: "input", value: "hel", now: 1_000 },
        { type: "pause", now: 3_000 },
        { type: "input", value: "ignore me", now: 8_000 },
        { type: "resume", now: 9_000 },
        { type: "input", value: "hello", now: 9_500 },
        { type: "tick", now: 11_000 },
      ],
      context,
    );
    expect(resumed.status).toBe("running");
    expect(computeStats(resumed, context.target, context.durationMs).elapsedMs).toBe(4_000);
  });

  it("pausing after time expires produces a finished result", () => {
    const state = run(
      [
        { type: "input", value: "hello", now: 0 },
        { type: "pause", now: 25_000 },
      ],
      context,
    );
    expect(state.status).toBe("finished");
    expect(state.finishReason).toBe("time");
    expect(state.accumulatedMs).toBe(10_000);
  });

  it("drops extra characters at the end of the target", () => {
    const state = run(
      [{ type: "input", value: "hello world!!", now: 0 }],
      makeContext("hello world", 30_000),
    );
    expect(state.typed).toEqual(splitGraphemes("hello world"));
    expect(state.status).toBe("finished");
  });

  it("resets immediately when the reset key changes, even before a reset action", () => {
    const oldContext = makeContext("hello", 10_000, "old");
    const oldState = run(
      [
        { type: "input", value: "he", now: 0 },
        { type: "tick", now: 500 },
      ],
      oldContext,
    );
    const newContext = makeContext("world", 10_000, "new");

    const ticked = testReducer(oldState, { type: "tick", now: 600 }, newContext);
    expect(ticked.resetKey).toBe("new");
    expect(ticked.status).toBe("idle");
    expect(ticked.typed).toEqual([]);

    const typed = testReducer(oldState, { type: "input", value: "w", now: 600 }, newContext);
    expect(typed.resetKey).toBe("new");
    expect(typed.typed).toEqual(["w"]);
    expect(typed.status).toBe("running");
    expect(typed.correctKeystrokes).toBe(1);
  });

  it("backspacing all the way is free and returns to an empty attempt", () => {
    const state = run(
      [
        { type: "input", value: "hex", now: 0 },
        { type: "input", value: "", now: 100 },
        { type: "tick", now: 1_000 },
      ],
      context,
    );
    expect(state.typed).toEqual([]);
    expect(state.correctKeystrokes).toBe(2);
    expect(state.incorrectKeystrokes).toBe(1);
    expect(computeStats(state, context.target, context.durationMs).accuracy).toBe(66.7);
  });
});
