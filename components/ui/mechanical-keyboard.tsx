"use client";

import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { LoaderCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VintageKeyboard } from "@/components/ui/vintage-keyboard";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  playKeySound,
  preloadSoundPack,
  warmUpAudioEngine,
  type KeySoundCategory,
} from "@/lib/keyboard/audio-engine";
import {
  buildKeyboardLayout,
  keyDisplayName,
  type KeyboardKey,
} from "@/lib/keyboard/layouts";
import type { KeyboardModel } from "@/lib/keyboard/models";
import {
  isLegacySoundPackId,
  type SoundPackId,
} from "@/lib/keyboard/sound-packs";
import { cn } from "@/lib/utils";
import {
  createOrbitInput,
  type KeyboardProjection,
  type OrbitInput,
} from "./keyboard3d/types";

const KeyboardScene = dynamic(() => import("./keyboard3d/scene"), {
  ssr: false,
  loading: () => null,
});

export type VirtualKeyPayload = {
  code: string;
  label: string;
  char: string | undefined;
  shiftChar: string | undefined;
};

export type MechanicalKeyboardProps = {
  /** Resolved board to render (preset or Builder build). */
  model: KeyboardModel;
  soundPack: SoundPackId;
  volume: number;
  muted: boolean;
  captureSelector?: string;
  idleLabel?: string;
  /** Fired when a 3D keycap is clicked cleanly (no drag). */
  onVirtualKey?: (key: VirtualKeyPayload) => void;
  className?: string;
};

class SceneErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
]);

function isTextEntryElement(el: HTMLElement): boolean {
  if (el.isContentEditable) return true;
  const tag = el.tagName?.toLowerCase();
  if (tag === "textarea") return true;
  if (tag === "input") {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

const INTERACTIVE_SELECTOR =
  "button, a[href], select, summary, [role='button'], [role='slider'], [role='tab'], [role='menuitem'], [role='checkbox'], [role='switch']";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function inferSoundCategory(code: string): KeySoundCategory {
  if (code === "Space") return "spacebar";
  if (code === "Enter" || code === "NumpadEnter") return "enter";
  if (code === "Backspace") return "backspace";
  if (
    code === "Tab" ||
    code === "CapsLock" ||
    code === "Escape" ||
    code === "Delete" ||
    code.startsWith("Shift") ||
    code.startsWith("Control") ||
    code.startsWith("Alt") ||
    code.startsWith("Meta") ||
    code.startsWith("Arrow") ||
    code.startsWith("F")
  ) {
    return "modifier";
  }
  return "normal";
}

function useReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

/* --------------------------- WebGL capability ---------------------------- */

type RendererMode = "checking" | "3d" | "fallback";

let cachedRenderer: "3d" | "fallback" | null = null;

function detectRenderer(): "3d" | "fallback" {
  if (cachedRenderer) return cachedRenderer;
  let supported = false;
  try {
    const canvas = document.createElement("canvas");
    const context =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    supported = !!context;
    const lose = (context as WebGLRenderingContext | null)?.getExtension(
      "WEBGL_lose_context",
    );
    lose?.loseContext();
  } catch {
    supported = false;
  }
  cachedRenderer = supported ? "3d" : "fallback";
  return cachedRenderer;
}

function subscribeRenderer(): () => void {
  return () => {};
}

function getServerRenderer(): RendererMode {
  return "checking";
}

function formatClock(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

/**
 * 3D virtual keyboard for the keyboard area beneath the passage.
 *
 * - Click a keycap to press and type it; hold and drag to orbit the board.
 * - Drag the two rotary knobs (HTML hotspots pinned over the projected 3D
 *   knobs) to turn them without orbiting.
 * - Scroll over the stage to zoom, and use Reset view to return to centre.
 * - Physical keys animate and play the selected sound pack.
 * - Falls back to the classic CSS keyboard if WebGL or the 3D chunk fails.
 */
export function MechanicalKeyboard({
  model,
  soundPack,
  volume,
  muted,
  captureSelector,
  idleLabel = "Press any key...",
  onVirtualKey,
  className,
}: MechanicalKeyboardProps) {
  const layout = useMemo(
    () => buildKeyboardLayout(model.layout),
    [model.layout],
  );
  const keyByCode = useMemo(() => {
    const map = new Map<string, KeyboardKey>();
    for (const key of layout.keys) map.set(key.code, key);
    return map;
  }, [layout]);

  const reducedMotion = useReducedMotion();
  const coarsePointer = useMediaQuery("(pointer: coarse)");

  const detectedRenderer = useSyncExternalStore(
    subscribeRenderer,
    detectRenderer,
    getServerRenderer,
  );
  const [rendererFailed, setRendererFailed] = useState(false);
  const mode: RendererMode =
    rendererFailed || detectedRenderer === "fallback"
      ? "fallback"
      : detectedRenderer;
  const [sceneReady, setSceneReady] = useState(false);
  const [projection, setProjection] = useState<KeyboardProjection | null>(null);
  const [pressedCodes, setPressedCodes] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [liveKey, setLiveKey] = useState("");
  const [knobDegrees, setKnobDegrees] = useState<[number, number]>([0, 0]);
  const [knobDragging, setKnobDragging] = useState<number | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [now, setNow] = useState<Date | null>(null);
  // A different hardware base or layout is a fresh scene: recentre the view,
  // knobs and loader. Style-only edits (colour, profile) update in place.
  const sceneKey = `${model.id}|${model.layout}`;
  const [loadedSceneKey, setLoadedSceneKey] = useState(sceneKey);
  if (loadedSceneKey !== sceneKey) {
    setLoadedSceneKey(sceneKey);
    setSceneReady(false);
    setProjection(null);
    setKnobDegrees([0, 0]);
    setKnobDragging(null);
    setDragging(false);
  }

  const stageRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<OrbitInput>(createOrbitInput());
  const pointerRef = useRef<{
    id: number;
    x: number;
    y: number;
    startX: number;
    startY: number;
  } | null>(null);
  const physicalRef = useRef<Set<string>>(new Set());
  const virtualRef = useRef<Set<string>>(new Set());
  const knobDragRef = useRef<{
    index: number;
    pointerId: number;
    startX: number;
    startY: number;
    startDeg: number;
  } | null>(null);
  const virtualKeyRef = useRef(onVirtualKey);
  useEffect(() => {
    virtualKeyRef.current = onVirtualKey;
  }, [onVirtualKey]);

  /* ------------------------------- Clock --------------------------------- */

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  /* --------------------------- Press helpers ----------------------------- */

  const addPressed = useCallback((code: string) => {
    setPressedCodes((previous) => {
      if (previous.has(code)) return previous;
      const next = new Set(previous);
      next.add(code);
      return next;
    });
  }, []);

  const removePressed = useCallback((code: string) => {
    setPressedCodes((previous) => {
      if (!previous.has(code)) return previous;
      const next = new Set(previous);
      next.delete(code);
      return next;
    });
  }, []);

  const playFor = useCallback(
    (category: KeySoundCategory, key: string, pan: number) => {
      playKeySound({
        soundPack,
        category,
        key,
        pan,
        volume,
        muted,
      });
    },
    [soundPack, volume, muted],
  );

  const panForKey = useCallback(
    (key: KeyboardKey) => ((key.x / layout.width) * 2 - 1) * 0.45,
    [layout.width],
  );

  const handleKeyPointerDown = useCallback(
    (key: KeyboardKey) => {
      virtualRef.current.add(key.code);
      addPressed(key.code);
      setLiveKey(keyDisplayName(key.code, key.label));
      playFor(key.sound, key.code, panForKey(key));
    },
    [addPressed, panForKey, playFor],
  );

  const handleKeyPointerUp = useCallback(
    (key: KeyboardKey) => {
      virtualRef.current.delete(key.code);
      // Keep the tap animated briefly so a fast click is still visible.
      window.setTimeout(() => {
        if (
          !virtualRef.current.has(key.code) &&
          !physicalRef.current.has(key.code)
        ) {
          removePressed(key.code);
        }
      }, 90);
    },
    [removePressed],
  );

  // Fired by the scene only for a real tap (pointer moved 5px or less).
  const handleKeyClick = useCallback((key: KeyboardKey) => {
    virtualKeyRef.current?.({
      code: key.code,
      label: key.label,
      char: key.char,
      shiftChar: key.shiftChar,
    });
  }, []);

  const releaseAllVirtual = useCallback(() => {
    const virtual = virtualRef.current;
    if (virtual.size === 0) return;
    for (const code of Array.from(virtual)) {
      if (!physicalRef.current.has(code)) removePressed(code);
    }
    virtual.clear();
  }, [removePressed]);

  /* ------------------------ Physical keyboard ---------------------------- */

  useEffect(() => {
    if (mode !== "3d") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const targetEl =
        event.target instanceof HTMLElement
          ? event.target
          : document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      const captureEl =
        captureSelector && targetEl ? targetEl.closest(captureSelector) : null;
      const isCapture = !!captureEl;

      if (!isCapture && targetEl && isTextEntryElement(targetEl)) return;
      if (!isCapture && targetEl?.closest(INTERACTIVE_SELECTOR)) return;
      // Shortcuts such as Copy or Refresh should not play typing sounds.
      if (isCapture && (event.ctrlKey || event.metaKey)) return;

      const code = event.code;
      if (!code) return;
      const key = keyByCode.get(code);
      const category = key ? key.sound : inferSoundCategory(code);
      const pan = key ? panForKey(key) : 0;

      if (!event.repeat) {
        physicalRef.current.add(code);
        addPressed(code);
      }
      setLiveKey(
        key
          ? keyDisplayName(code, key.label)
          : keyDisplayName(code, event.key === " " ? "Space" : event.key),
      );
      playFor(category, code, pan);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const code = event.code;
      if (!code) return;
      physicalRef.current.delete(code);
      if (!virtualRef.current.has(code)) removePressed(code);
    };

    const releaseAll = () => {
      physicalRef.current.clear();
      virtualRef.current.clear();
      orbitRef.current.dragging = false;
      orbitRef.current.dx = 0;
      orbitRef.current.dy = 0;
      pointerRef.current = null;
      setDragging(false);
      setPressedCodes((previous) => (previous.size === 0 ? previous : new Set()));
      setLiveKey("");
    };

    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releaseAll);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseAll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [
    mode,
    captureSelector,
    keyByCode,
    addPressed,
    removePressed,
    panForKey,
    playFor,
  ]);

  /* ------------------------------ Orbit ---------------------------------- */

  const handleEndOrbit = useCallback((pointerId?: number) => {
    const pointer = pointerRef.current;
    if (!pointer) return;
    if (pointerId !== undefined && pointer.id !== pointerId) return;
    pointerRef.current = null;
    orbitRef.current.dragging = false;
    setDragging(false);
  }, []);

  // Release keys and drag state if the mouse/touch lifts anywhere on the page.
  useEffect(() => {
    if (mode !== "3d") return;
    const onPointerUp = (event: PointerEvent) => {
      handleEndOrbit(event.pointerId);
      releaseAllVirtual();
    };
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [mode, handleEndOrbit, releaseAllVirtual]);

  // Warm audio and fetch the active sample pack in the background.
  useEffect(() => {
    let armed = true;
    const warm = () => {
      if (!armed) return;
      armed = false;
      warmUpAudioEngine();
      preloadSoundPack(soundPack);
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
    window.addEventListener("pointerdown", warm, { passive: true });
    window.addEventListener("keydown", warm);
    return () => {
      window.removeEventListener("pointerdown", warm);
      window.removeEventListener("keydown", warm);
    };
  }, [soundPack]);

  const onStagePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (mode !== "3d") return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if ((event.target as HTMLElement).closest("[data-keyboard-control]")) return;
      // Keep focus in the typing field while interacting with the 3D view.
      event.preventDefault();
      const orbit = orbitRef.current;
      orbit.dragging = true;
      orbit.moved = false;
      orbit.dx = 0;
      orbit.dy = 0;
      pointerRef.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
      };
      setDragging(true);
    },
    [mode],
  );

  const onStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const pointer = pointerRef.current;
      if (!pointer || pointer.id !== event.pointerId || mode !== "3d") return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (dx === 0 && dy === 0) return;
      const orbit = orbitRef.current;
      orbit.dx += dx;
      orbit.dy += dy;
      if (
        !orbit.moved &&
        Math.hypot(
          event.clientX - pointer.startX,
          event.clientY - pointer.startY,
        ) > 4
      ) {
        orbit.moved = true;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    },
    [mode],
  );

  const onStagePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      handleEndOrbit(event.pointerId);
      releaseAllVirtual();
    },
    [handleEndOrbit, releaseAllVirtual],
  );

  /* ------------------------------ Knobs ---------------------------------- */

  const handleKnobDown = useCallback(
    (index: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (mode !== "3d") return;
      event.preventDefault();
      event.stopPropagation();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is best-effort (older Safari).
      }
      knobDragRef.current = {
        index,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startDeg: knobDegrees[index] ?? 0,
      };
      setKnobDragging(index);
    },
    [mode, knobDegrees],
  );

  const handleKnobMove = useCallback(
    (index: number, event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = knobDragRef.current;
      if (!drag || drag.index !== index || drag.pointerId !== event.pointerId) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const delta =
        drag.startY - event.clientY + (event.clientX - drag.startX) * 0.35;
      const next = Math.round(clamp(drag.startDeg + delta * 0.9, -540, 540));
      setKnobDegrees((previous) => {
        if (previous[index] === next) return previous;
        const updated: [number, number] = [previous[0], previous[1]];
        updated[index] = next;
        return updated;
      });
    },
    [],
  );

  const handleKnobEnd = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = knobDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      knobDragRef.current = null;
      setKnobDragging(null);
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore: capture may already be released.
      }
    },
    [],
  );

  /* ------------------------------ Scene ---------------------------------- */

  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleProjection = useCallback(
    (next: KeyboardProjection) => setProjection(next),
    [],
  );
  const handleSceneError = useCallback(() => setRendererFailed(true), []);

  const timeText = now ? formatClock(now) : "--:--";
  const dateText = now ? formatDate(now) : "—";
  const idle = liveKey.length === 0;
  const is3d = mode === "3d";
  const legacyPreset = isLegacySoundPackId(soundPack) ? soundPack : "walnut";
  const keyCentersJson = JSON.stringify(projection?.keys ?? {});

  return (
    <section
      aria-label="Virtual keyboard"
      data-testid="mechanical-keyboard"
      data-model={model.id}
      data-renderer={mode}
      data-knob-1={knobDegrees[0]}
      data-knob-2={knobDegrees[1]}
      data-live-key={liveKey}
      className={cn("w-full", className)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <div
          ref={stageRef}
          data-testid="keyboard-stage"
          data-key-centers={keyCentersJson}
          data-dragging={dragging ? "true" : "false"}
          data-reduced-motion={reducedMotion ? "true" : "false"}
          onPointerDown={is3d ? onStagePointerDown : undefined}
          onPointerMove={is3d ? onStagePointerMove : undefined}
          onPointerUp={is3d ? onStagePointerUp : undefined}
          onPointerCancel={is3d ? onStagePointerUp : undefined}
          onContextMenu={(event) => {
            if (is3d) event.preventDefault();
          }}
          className={cn(
            "keyboard-stage relative min-w-0 flex-1 touch-none select-none overflow-hidden rounded-[1.25rem]",
            "h-[250px] sm:h-[300px] lg:h-[340px]",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          {is3d && (
            <SceneErrorBoundary key={sceneKey} onError={handleSceneError}>
              <KeyboardScene
                model={model}
                pressedCodes={pressedCodes}
                liveKey={liveKey || idleLabel}
                knobDegrees={knobDegrees}
                resetSignal={resetSignal}
                reducedMotion={reducedMotion}
                orbitRef={orbitRef}
                onKeyPointerDown={handleKeyPointerDown}
                onKeyPointerUp={handleKeyPointerUp}
                onKeyClick={handleKeyClick}
                onProjection={handleProjection}
                onReady={handleSceneReady}
              />
            </SceneErrorBoundary>
          )}

          {mode === "fallback" && (
            <div
              data-testid="keyboard-fallback"
              className="flex h-full w-full items-center justify-center overflow-hidden px-2"
            >
              <VintageKeyboard
                preset={legacyPreset}
                volume={volume}
                muted={muted}
                captureSelector={captureSelector}
                idleLabel={idleLabel}
                className="max-h-full"
              />
            </div>
          )}

          {/* Loader fades out when the first 3D frame is ready. */}
          {(mode === "checking" || is3d) && (
            <div
              data-testid="keyboard-loader"
              data-ready={sceneReady ? "true" : "false"}
              aria-hidden={sceneReady ? "true" : undefined}
              role={sceneReady ? undefined : "status"}
              className={cn(
                "pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[#221a14]/95 text-[#f3e7d3]",
                "transition-opacity duration-500 ease-out motion-reduce:transition-none",
                sceneReady ? "opacity-0" : "opacity-100",
              )}
            >
              <LoaderCircle
                className="size-6 animate-spin text-[#ff9a5c] motion-reduce:animate-none"
                aria-hidden="true"
              />
              <p className="font-mono text-[0.66rem] uppercase tracking-[0.2em] text-[#f3e7d3]/80">
                Preparing 3D keyboard
              </p>
            </div>
          )}
          {mode === "fallback" && (
            <span className="sr-only" role="status">
              3D preview is unavailable. Showing the classic keyboard instead.
            </span>
          )}

          {/* Knob hotspots stay pinned over the projected 3D knobs. */}
          {is3d &&
            projection?.knobs.map((point, index) => (
              <button
                key={index}
                type="button"
                data-testid={`keyboard-knob-${index + 1}`}
                data-keyboard-control="knob"
                data-angle={knobDegrees[index] ?? 0}
                aria-label={`Turn ${model.knobs === 2 ? (index === 0 ? "left" : "right") : ""} rotary knob (drag up or down)`}
                onPointerDown={(event) => handleKnobDown(index, event)}
                onPointerMove={(event) => handleKnobMove(index, event)}
                onPointerUp={handleKnobEnd}
                onPointerCancel={handleKnobEnd}
                onLostPointerCapture={handleKnobEnd}
                onKeyDown={(event) => {
                  if (event.key === "ArrowUp" || event.key === "ArrowRight") {
                    event.preventDefault();
                    setKnobDegrees((previous) => {
                      const updated: [number, number] = [previous[0], previous[1]];
                      updated[index] = clamp(previous[index] + 12, -540, 540);
                      return updated;
                    });
                  } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    setKnobDegrees((previous) => {
                      const updated: [number, number] = [previous[0], previous[1]];
                      updated[index] = clamp(previous[index] - 12, -540, 540);
                      return updated;
                    });
                  }
                }}
                style={{ left: `${point.x}px`, top: `${point.y}px` }}
                className={cn(
                  "absolute z-20 size-12 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full outline-none",
                  "focus-visible:ring-2 focus-visible:ring-[#ffb27a]/80",
                  knobDragging === index ? "cursor-grabbing" : "cursor-grab",
                )}
              />
            ))}

          {is3d && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                data-testid="keyboard-reset-view"
                data-keyboard-control="reset"
                onPointerDown={(event) => {
                  // Keep focus in the typing field (and keep the attempt
                  // running) while clicking the toolbar button.
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  setResetSignal((value) => value + 1);
                }}
                className="absolute bottom-2.5 right-2.5 z-10 h-8 gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 text-[0.72rem] font-medium text-[#f5ead8] backdrop-blur-md hover:bg-black/45 hover:text-white"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset view
              </Button>
              <p className="pointer-events-none absolute bottom-2.5 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-black/30 px-3 py-1 font-mono text-[0.62rem] uppercase tracking-[0.1em] text-[#f0e2cc]/80 backdrop-blur-md md:block">
                {coarsePointer
                  ? "Drag to orbit · Tap keys to type"
                  : "Drag to orbit · Scroll to zoom · Click keys to type"}
              </p>
            </>
          )}
        </div>

        {/* Side display: live key, clock and date */}
        <aside
          data-testid="keyboard-side-display"
          aria-label="Keyboard display"
          className={cn(
            "keyboard-side-display flex shrink-0 flex-row items-center justify-between gap-3 rounded-[1.25rem] border border-white/10 px-4 py-3",
            "sm:w-[11rem] sm:flex-col sm:items-stretch sm:justify-start sm:gap-0 sm:px-4 sm:py-4",
          )}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[0.58rem] uppercase tracking-[0.2em] text-[#ffcf9e]/70">
                Key display
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full transition-colors",
                  idle
                    ? "bg-[#ffb27a]/40"
                    : "bg-[#ff9a5c] shadow-[0_0_10px_#ff9a5c]",
                )}
              />
            </div>
            <p
              data-testid="keyboard-live-key"
              data-state={idle ? "idle" : "active"}
              aria-live="polite"
              className={cn(
                "mt-1.5 break-words font-mono",
                idle
                  ? "text-[0.82rem] leading-snug text-[#ffcf9e]/70 sm:min-h-[3.3rem] sm:text-[0.9rem]"
                  : "text-2xl font-semibold text-[#ffb27a] [text-shadow:0_0_18px_rgba(255,138,74,0.55)] sm:min-h-[3.3rem] sm:text-[2rem] sm:leading-none",
              )}
            >
              {idle ? idleLabel : liveKey}
            </p>
          </div>

          <div className="sm:mt-auto sm:border-t sm:border-white/10 sm:pt-3">
            <time
              data-testid="keyboard-clock"
              dateTime={now ? now.toISOString() : undefined}
              className="block font-mono text-lg font-semibold leading-none tabular-nums tracking-tight text-[#ffe6c7] sm:text-[1.55rem]"
            >
              {timeText}
            </time>
            <span
              data-testid="keyboard-date"
              className="mt-1 block font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[#ffcf9e]/65"
            >
              {dateText}
            </span>
          </div>
        </aside>
      </div>

      {/* Screen-reader-friendly knob/status summary and tiny footer */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-[0.68rem] leading-relaxed text-ink-soft">
        <span className="truncate">
          {model.name}
          {model.knobs > 0 && (
            <span className="hidden sm:inline">
              {" "}
              · {model.knobs === 2 ? "2 knobs" : "1 knob"}
            </span>
          )}
        </span>
        <span className="hidden font-mono text-[0.62rem] uppercase tracking-[0.1em] sm:inline">
          {is3d
            ? "Drag stage to orbit · Click a key to type"
            : "Classic keyboard view"}
        </span>
      </div>
    </section>
  );
}
