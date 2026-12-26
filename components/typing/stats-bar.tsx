"use client";

import {
  TEST_DURATIONS,
  durationLabel,
  type TestDurationSec,
} from "@/hooks/use-keyboard-preferences";
import type { TestStats } from "@/lib/typing/engine";
import { cn } from "@/lib/utils";

type StatsBarProps = {
  durationSec: TestDurationSec;
  onDurationChange: (durationSec: TestDurationSec) => void;
  stats: TestStats;
  className?: string;
};

function formatLeft(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatElapsed(elapsedMs: number): string {
  const safe = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function Stat({
  label,
  value,
  emphasis = false,
  testId,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  testId?: string;
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-ink-muted">
        {label}
      </dt>
      <dd
        data-testid={testId}
        className={cn(
          "font-mono text-xl leading-none tracking-tight tabular-nums sm:text-2xl",
          emphasis ? "font-semibold text-ink" : "font-medium text-ink",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

export function StatsBar({
  durationSec,
  onDurationChange,
  stats,
  className,
}: StatsBarProps) {
  const free = durationSec === "free";

  return (
    <div
      className={cn(
        "flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div>
        <p className="eyebrow mb-2" id="duration-label">
          Test length
        </p>
        <div
          role="radiogroup"
          aria-labelledby="duration-label"
          data-testid="duration-group"
          className="glass-segmented inline-flex rounded-full p-1"
        >
          {TEST_DURATIONS.map((duration) => {
            const active = duration === durationSec;
            return (
              <button
                key={duration}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={
                  duration === "free"
                    ? "Free — untimed, type the whole text"
                    : `${duration} seconds`
                }
                data-testid={`duration-${duration}`}
                onClick={() => onDurationChange(duration)}
                className={cn(
                  "h-8 rounded-full px-3.5 text-sm font-medium tabular-nums transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-desk sm:px-4",
                  active
                    ? "bg-oxblood text-primary-foreground shadow-[0_1px_2px_rgba(43,33,25,0.25),inset_0_1px_0_rgba(255,255,255,0.2)]"
                    : "text-ink-muted hover:bg-ink/[0.045] hover:text-ink",
                )}
              >
                {durationLabel(duration)}
              </button>
            );
          })}
        </div>
      </div>

      <dl className="grid grid-cols-4 gap-x-4 gap-y-2 sm:gap-x-7">
        <Stat
          label={free ? "Elapsed" : "Time"}
          value={
            free
              ? formatElapsed(stats.elapsedMs)
              : formatLeft(stats.timeLeftSec)
          }
          testId="stat-time"
        />
        <Stat
          label="WPM"
          value={String(stats.netWpm)}
          emphasis
          testId="stat-wpm"
        />
        <Stat label="Raw" value={String(stats.rawWpm)} testId="stat-raw" />
        <Stat
          label="Accuracy"
          value={`${Math.round(stats.accuracy)}%`}
          testId="stat-accuracy"
        />
      </dl>
    </div>
  );
}
