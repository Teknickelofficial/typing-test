"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_KEYBOARD_MODEL,
  isKeyboardModelId,
  type KeyboardModelId,
} from "@/lib/keyboard/models";
import {
  parseKeyboardBuild,
  sanitizeKeyboardBuild,
  type KeyboardBuild,
} from "@/lib/keyboard/build";
import {
  DEFAULT_SOUND_PACK,
  isLegacySoundPackId,
  isSoundPackId,
  type SoundPackId,
} from "@/lib/keyboard/sound-packs";

export const TEST_DURATIONS = [15, 30, 60, "free"] as const;
export type TestDurationSec = (typeof TEST_DURATIONS)[number];

export type Preferences = {
  keyboardModel: KeyboardModelId;
  soundPack: SoundPackId;
  volume: number;
  muted: boolean;
  durationSec: TestDurationSec;
  /** Custom board activated from the Keyboard Builder, or null. */
  customBuild: KeyboardBuild | null;
};

export const DEFAULT_PREFERENCES: Preferences = {
  keyboardModel: DEFAULT_KEYBOARD_MODEL,
  soundPack: DEFAULT_SOUND_PACK,
  volume: 0.75,
  muted: false,
  durationSec: 30,
  customBuild: null,
};

const STORAGE_KEY = "typewright:preferences:v1";

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function isTestDuration(value: unknown): value is TestDurationSec {
  return (
    value === "free" ||
    (typeof value === "number" &&
      (TEST_DURATIONS as readonly unknown[]).includes(value))
  );
}

/** "Free" for untimed sessions, otherwise the number of seconds. */
export function durationLabel(value: TestDurationSec): string {
  return value === "free" ? "Free" : `${value}s`;
}

/**
 * Reads whatever is usable from unknown stored data. Older versions stored a
 * single `preset` that controlled both finish and sound; it is migrated into
 * the matching keyboard model and sound pack.
 */
export function sanitizePreferences(raw: unknown): Preferences {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFERENCES };
  const record = raw as Record<string, unknown>;
  const legacyPreset = record.preset;

  const keyboardModel: KeyboardModelId = isKeyboardModelId(record.keyboardModel)
    ? record.keyboardModel
    : isKeyboardModelId(legacyPreset)
      ? legacyPreset
      : DEFAULT_PREFERENCES.keyboardModel;

  const soundPack: SoundPackId = isSoundPackId(record.soundPack)
    ? record.soundPack
    : isLegacySoundPackId(legacyPreset)
      ? legacyPreset
      : DEFAULT_PREFERENCES.soundPack;

  return {
    keyboardModel,
    soundPack,
    volume:
      typeof record.volume === "number" && Number.isFinite(record.volume)
        ? clamp01(record.volume)
        : DEFAULT_PREFERENCES.volume,
    muted:
      typeof record.muted === "boolean"
        ? record.muted
        : DEFAULT_PREFERENCES.muted,
    durationSec: isTestDuration(record.durationSec)
      ? record.durationSec
      : DEFAULT_PREFERENCES.durationSec,
    customBuild: parseKeyboardBuild(record.customBuild),
  };
}

function readStoredPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizePreferences(JSON.parse(raw));
  } catch {
    // Storage is blocked or contains invalid JSON: fall back to defaults.
  }
  return { ...DEFAULT_PREFERENCES };
}

function writeStoredPreferences(preferences: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage quota or privacy-mode failures.
  }
}

/*
 * A tiny external store keeps preferences in sync across components and tabs.
 * The server snapshot is always the defaults, so hydration is stable; React
 * re-reads the client snapshot right after hydration.
 */
let cached: Preferences | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cached = readStoredPreferences();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): Preferences {
  if (!cached) cached = readStoredPreferences();
  return cached;
}

function getServerSnapshot(): Preferences {
  return DEFAULT_PREFERENCES;
}

function updatePreferences(update: (current: Preferences) => Preferences): void {
  const next = update(getSnapshot());
  cached = next;
  writeStoredPreferences(next);
  for (const listener of listeners) listener();
}

/**
 * Keyboard model, sound pack, volume and test length persisted in
 * localStorage. Defaults render on the server; stored values apply after
 * hydration.
 */
export function usePreferences() {
  const preferences = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  // Choosing a fixed model replaces any custom Builder board.
  const setKeyboardModel = useCallback((keyboardModel: KeyboardModelId) => {
    updatePreferences((current) => ({
      ...current,
      keyboardModel,
      customBuild: null,
    }));
  }, []);

  /**
   * Activates a Builder build for practice. Pass `soundPack` to also adopt the
   * build's switch sound ("Use this sound too"); otherwise the current sound
   * pack choice is left untouched.
   */
  const activateBuild = useCallback(
    (build: KeyboardBuild, options?: { soundPack?: SoundPackId }) => {
      const safeBuild = sanitizeKeyboardBuild(build);
      updatePreferences((current) => ({
        ...current,
        keyboardModel: safeBuild.basePreset,
        customBuild: safeBuild,
        soundPack: options?.soundPack ?? current.soundPack,
      }));
    },
    [],
  );

  const setSoundPack = useCallback((soundPack: SoundPackId) => {
    updatePreferences((current) => ({ ...current, soundPack }));
  }, []);

  const setVolume = useCallback((volume: number) => {
    updatePreferences((current) => ({
      ...current,
      volume: clamp01(volume),
    }));
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    updatePreferences((current) => ({ ...current, muted }));
  }, []);

  const toggleMuted = useCallback(() => {
    updatePreferences((current) => ({ ...current, muted: !current.muted }));
  }, []);

  const setDurationSec = useCallback((durationSec: TestDurationSec) => {
    updatePreferences((current) => ({ ...current, durationSec }));
  }, []);

  return {
    preferences,
    setKeyboardModel,
    setSoundPack,
    setVolume,
    setMuted,
    toggleMuted,
    setDurationSec,
    activateBuild,
  };
}
