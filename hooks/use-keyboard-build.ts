"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  DEFAULT_KEYBOARD_BUILD,
  KEYBOARD_BUILD_STORAGE_KEY,
  createDefaultBuild,
  sanitizeKeyboardBuild,
  type KeyboardBuild,
} from "@/lib/keyboard/build";

function readStoredBuild(): KeyboardBuild {
  try {
    const raw = window.localStorage.getItem(KEYBOARD_BUILD_STORAGE_KEY);
    if (raw) return sanitizeKeyboardBuild(JSON.parse(raw));
  } catch {
    // Storage blocked or invalid JSON: start from the default TKL build.
  }
  return createDefaultBuild();
}

function writeStoredBuild(build: KeyboardBuild): void {
  try {
    window.localStorage.setItem(KEYBOARD_BUILD_STORAGE_KEY, JSON.stringify(build));
  } catch {
    // Ignore quota or privacy-mode failures; the session still works in memory.
  }
}

let cached: KeyboardBuild | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEYBOARD_BUILD_STORAGE_KEY && event.key !== null) return;
    cached = readStoredBuild();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): KeyboardBuild {
  if (!cached) cached = readStoredBuild();
  return cached;
}

function getServerSnapshot(): KeyboardBuild {
  return DEFAULT_KEYBOARD_BUILD;
}

function commit(next: KeyboardBuild): void {
  cached = next;
  writeStoredBuild(next);
  for (const listener of listeners) listener();
}

export function setStoredKeyboardBuild(next: KeyboardBuild): void {
  commit(sanitizeKeyboardBuild(next));
}

/**
 * The Builder's auto-saved build, mirrored to `localStorage`
 * (`typewright:keyboard-build:v1`). Server renders show the default TKL
 * build; the stored build applies right after hydration.
 */
export function useKeyboardBuild() {
  const build = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setBuild = useCallback((next: KeyboardBuild) => {
    commit(sanitizeKeyboardBuild(next));
  }, []);

  const updateBuild = useCallback(
    (updater: (current: KeyboardBuild) => KeyboardBuild) => {
      commit(sanitizeKeyboardBuild(updater(getSnapshot())));
    },
    [],
  );

  const resetBuild = useCallback(() => {
    commit(createDefaultBuild());
  }, []);

  return { build, setBuild, updateBuild, resetBuild };
}
