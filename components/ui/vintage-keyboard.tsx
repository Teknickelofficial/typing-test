"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  playKeySound,
  warmUpAudioEngine,
  type KeySoundCategory,
} from "@/lib/keyboard/audio-engine";
import {
  DEFAULT_KEYBOARD_PRESET,
  getKeyboardPreset,
  type KeyboardPresetId,
  type KeyboardTheme,
} from "@/lib/keyboard/presets";

interface KeyConfig {
  id: string;
  label: string;
  shiftLabel?: string;
  width?: number;
  muted?: boolean;
  align?: "left" | "center";
  small?: boolean;
}

type KeyRow = KeyConfig[];
type KeyTrigger = { press: () => void; release: () => void };

const ROWS: KeyRow[] = [
  [
    { id: "esc", label: "Esc", small: true, align: "left" },
    { id: "1", label: "1", shiftLabel: "!" },
    { id: "2", label: "2", shiftLabel: "@" },
    { id: "3", label: "3", shiftLabel: "#" },
    { id: "4", label: "4", shiftLabel: "$" },
    { id: "5", label: "5", shiftLabel: "%" },
    { id: "6", label: "6", shiftLabel: "^" },
    { id: "7", label: "7", shiftLabel: "&" },
    { id: "8", label: "8", shiftLabel: "*" },
    { id: "9", label: "9", shiftLabel: "(" },
    { id: "0", label: "0", shiftLabel: ")" },
    { id: "minus", label: "-", shiftLabel: "_" },
    { id: "equal", label: "=", shiftLabel: "+" },
    {
      id: "backspace",
      label: "Backspace",
      width: 2,
      small: true,
      align: "left",
    },
  ],
  [
    { id: "tab", label: "Tab", width: 1.5, align: "left", small: true },
    { id: "q", label: "Q" },
    { id: "w", label: "W" },
    { id: "e", label: "E" },
    { id: "r", label: "R" },
    { id: "t", label: "T" },
    { id: "y", label: "Y" },
    { id: "u", label: "U" },
    { id: "i", label: "I" },
    { id: "o", label: "O" },
    { id: "p", label: "P" },
    { id: "lbracket", label: "[", shiftLabel: "{" },
    { id: "rbracket", label: "]", shiftLabel: "}" },
    { id: "backslash", label: "\\", shiftLabel: "|", width: 1.5 },
  ],
  [
    { id: "caps", label: "CapsLock", width: 1.75, align: "left", small: true },
    { id: "a", label: "A" },
    { id: "s", label: "S" },
    { id: "d", label: "D" },
    { id: "f", label: "F" },
    { id: "g", label: "G" },
    { id: "h", label: "H" },
    { id: "j", label: "J" },
    { id: "k", label: "K" },
    { id: "l", label: "L" },
    { id: "semicolon", label: ";", shiftLabel: ":" },
    { id: "quote", label: "'", shiftLabel: '"' },
    { id: "enter", label: "Enter", width: 2.25, align: "left", small: true },
  ],
  [
    { id: "lshift", label: "Shift", width: 2.25, align: "left", small: true },
    { id: "z", label: "Z" },
    { id: "x", label: "X" },
    { id: "c", label: "C" },
    { id: "v", label: "V" },
    { id: "b", label: "B" },
    { id: "n", label: "N" },
    { id: "m", label: "M" },
    { id: "comma", label: ",", shiftLabel: "<" },
    { id: "period", label: ".", shiftLabel: ">" },
    { id: "slash", label: "/", shiftLabel: "?" },
    { id: "rshift", label: "Shift", width: 2.75, align: "left", small: true },
  ],
  [
    {
      id: "lctrl",
      label: "Ctrl",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
    {
      id: "lwin",
      label: "Win",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
    {
      id: "lalt",
      label: "Alt",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
    { id: "space", label: "", width: 6.25 },
    {
      id: "ralt",
      label: "Alt",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
    {
      id: "rwin",
      label: "Win",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
    {
      id: "fn",
      label: "Fn",
      width: 1.25,
      small: true,
      muted: true,
      align: "left",
    },
  ],
];

const PAN_STRENGTH = 0.3;
const ROW_UNITS = 15;

const KEY_PAN: Record<string, number> = (() => {
  const pans: Record<string, number> = {};
  for (const row of ROWS) {
    let cursor = 0;
    for (const key of row) {
      const width = key.width ?? 1;
      const center = cursor + width / 2;
      pans[key.id] = ((center / ROW_UNITS) * 2 - 1) * PAN_STRENGTH;
      cursor += width;
    }
  }
  return pans;
})();

const ALL_KEYS_BY_ID: Record<string, KeyConfig> = (() => {
  const map: Record<string, KeyConfig> = {};
  for (const row of ROWS) {
    for (const key of row) {
      map[key.id] = key;
    }
  }
  return map;
})();

const MODIFIER_KEY_IDS = new Set([
  "esc",
  "tab",
  "caps",
  "enter",
  "backspace",
  "lshift",
  "rshift",
  "lctrl",
  "lwin",
  "lalt",
  "ralt",
  "rwin",
  "fn",
]);

function getSoundCategory(id: string): KeySoundCategory {
  if (id === "space") return "spacebar";
  if (MODIFIER_KEY_IDS.has(id)) return "modifier";
  return "normal";
}

function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

const MODIFIER_DISPLAY_ORDER = ["Ctrl", "Shift", "Alt", "Win", "Fn"];

function getKeyDisplayLabel(id: string): string {
  if (id === "space") return "Space";
  return ALL_KEYS_BY_ID[id]?.label || id;
}

function getActiveKeyParts(ids: string[]): string[] | null {
  if (ids.length === 0) return null;
  const labels = Array.from(new Set(ids.map(getKeyDisplayLabel)));
  const modifiers = MODIFIER_DISPLAY_ORDER.filter((m) => labels.includes(m));
  const others = labels.filter((l) => !MODIFIER_DISPLAY_ORDER.includes(l));
  return [...modifiers, ...others];
}

function shiftLightness(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const adj = amount * 2.2;
  const rr = clamp(r + adj);
  const gg = clamp(g + adj);
  const bb = clamp(b + adj);
  return `rgb(${rr}, ${gg}, ${bb})`;
}

function hashKeyId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

interface KeyVariance {
  hueShift: number;
  lightnessShift: number;
  specularShiftX: number;
  specularShiftY: number;
  wearAngle: number;
  wearAmount: number;
  dust: boolean;
  dustX: number;
  dustY: number;
  microTilt: number;
  rimBias: number;
}

function getKeyVariance(id: string, small?: boolean): KeyVariance {
  const a = hashKeyId(id);
  const b = hashKeyId(id + "_b");
  const c = hashKeyId(id + "_c");
  const d = hashKeyId(id + "_d");
  const e = hashKeyId(id + "_e");
  return {
    hueShift: (a - 0.5) * 3,
    lightnessShift: (b - 0.5) * 4,
    specularShiftX: (c - 0.5) * 16,
    specularShiftY: (a * c - 0.5) * 12,
    wearAngle: b * 360,
    wearAmount: small ? 0.08 + c * 0.06 : 0.1 + d * 0.1,
    dust: false,
    dustX: 15 + c * 70,
    dustY: 15 + a * 70,
    microTilt: (e - 0.5) * 0.32,
    rimBias: 0.85 + e * 0.25,
  };
}

const CODE_TO_KEY_ID: Record<string, string> = {
  Escape: "esc",
  Digit1: "1",
  Digit2: "2",
  Digit3: "3",
  Digit4: "4",
  Digit5: "5",
  Digit6: "6",
  Digit7: "7",
  Digit8: "8",
  Digit9: "9",
  Digit0: "0",
  Minus: "minus",
  Equal: "equal",
  Backspace: "backspace",
  Tab: "tab",
  KeyQ: "q",
  KeyW: "w",
  KeyE: "e",
  KeyR: "r",
  KeyT: "t",
  KeyY: "y",
  KeyU: "u",
  KeyI: "i",
  KeyO: "o",
  KeyP: "p",
  BracketLeft: "lbracket",
  BracketRight: "rbracket",
  Backslash: "backslash",
  CapsLock: "caps",
  KeyA: "a",
  KeyS: "s",
  KeyD: "d",
  KeyF: "f",
  KeyG: "g",
  KeyH: "h",
  KeyJ: "j",
  KeyK: "k",
  KeyL: "l",
  Semicolon: "semicolon",
  Quote: "quote",
  Enter: "enter",
  ShiftLeft: "lshift",
  KeyZ: "z",
  KeyX: "x",
  KeyC: "c",
  KeyV: "v",
  KeyB: "b",
  KeyN: "n",
  KeyM: "m",
  Comma: "comma",
  Period: "period",
  Slash: "slash",
  ShiftRight: "rshift",
  ControlLeft: "lctrl",
  MetaLeft: "lwin",
  AltLeft: "lalt",
  Space: "space",
  AltRight: "ralt",
  MetaRight: "rwin",
};

const svgDataUri = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

const WOOD_GRAIN_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='460' height='460'>
  <filter id='g'>
    <feTurbulence type='fractalNoise' baseFrequency='0.14 0.0032' numOctaves='6' seed='23' stitchTiles='stitch' result='n'/>
    <feColorMatrix in='n' type='matrix' values='0 0 0 0 0.27  0 0 0 0 0.15  0 0 0 0 0.065  0 0 0 1.0 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#g)'/>
</svg>`);

const WOOD_GRAIN_FINE_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'>
  <filter id='gf'>
    <feTurbulence type='fractalNoise' baseFrequency='0.28 0.01' numOctaves='4' seed='71' stitchTiles='stitch' result='n'/>
    <feColorMatrix in='n' type='matrix' values='0 0 0 0 0.35  0 0 0 0 0.21  0 0 0 0 0.1  0 0 0 0.55 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#gf)'/>
</svg>`);

const WOOD_TONE_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='520' height='520'>
  <filter id='t'>
    <feTurbulence type='fractalNoise' baseFrequency='0.0045' numOctaves='2' seed='11' result='n'/>
    <feColorMatrix in='n' type='matrix' values='0 0 0 0 0.22  0 0 0 0 0.115  0 0 0 0 0.045  0 0 0 0.5 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#t)'/>
</svg>`);

const PBT_NOISE_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'>
  <filter id='n'>
    <feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='4' result='t'/>
    <feColorMatrix in='t' type='matrix' values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.045 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#n)'/>
</svg>`);

const END_GRAIN_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='80' height='80'>
  <filter id='e'>
    <feTurbulence type='turbulence' baseFrequency='0.24' numOctaves='3' seed='2' result='t'/>
    <feColorMatrix in='t' type='matrix' values='0 0 0 0 0.12  0 0 0 0 0.07  0 0 0 0 0.026  0 0 0 0.55 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#e)'/>
</svg>`);

const WOOD_PORE_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='260' height='260'>
  <filter id='p'>
    <feTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2' seed='31' result='t'/>
    <feColorMatrix in='t' type='matrix' values='0 0 0 0 0.05  0 0 0 0 0.025  0 0 0 0 0.008  0 0 0 0.075 0'/>
  </filter>
  <rect width='100%' height='100%' filter='url(#p)'/>
</svg>`);

const WOOD_MICROSCRATCH_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='620' height='420'>
  <defs>
    <filter id='s'>
      <feTurbulence type='fractalNoise' baseFrequency='0.012 0.09' numOctaves='2' seed='58' result='n'/>
      <feColorMatrix in='n' type='matrix' values='0 0 0 0 1  0 0 0 0 0.97  0 0 0 0 0.9  0 0 0 0.035 0'/>
    </filter>
  </defs>
  <rect width='100%' height='100%' filter='url(#s)'/>
</svg>`);

const WOOD_DENT_URI = svgDataUri(`
<svg xmlns='http://www.w3.org/2000/svg' width='700' height='500'>
  <defs>
    <radialGradient id='d1' cx='50%' cy='40%' r='60%'>
      <stop offset='0%' stop-color='#000' stop-opacity='0.13'/>
      <stop offset='55%' stop-color='#000' stop-opacity='0.04'/>
      <stop offset='100%' stop-color='#000' stop-opacity='0'/>
    </radialGradient>
    <radialGradient id='d2' cx='50%' cy='40%' r='60%'>
      <stop offset='0%' stop-color='#fff' stop-opacity='0.18'/>
      <stop offset='100%' stop-color='#fff' stop-opacity='0'/>
    </radialGradient>
  </defs>
  <ellipse cx='118' cy='72' rx='4.5' ry='2.1' fill='url(#d1)'/>
  <ellipse cx='120' cy='70' rx='1.6' ry='0.7' fill='url(#d2)'/>
  <ellipse cx='562' cy='410' rx='5.5' ry='2.5' fill='url(#d1)' transform='rotate(18 562 410)'/>
  <ellipse cx='564' cy='407' rx='1.9' ry='0.8' fill='url(#d2)' transform='rotate(18 564 407)'/>
  <ellipse cx='612' cy='58' rx='3.2' ry='1.4' fill='url(#d1)'/>
  <ellipse cx='34' cy='330' rx='2.7' ry='1.2' fill='url(#d1)'/>
</svg>`);

type DeviceTier = "mobile" | "tablet" | "desktop";

const MOBILE_BREAKPOINT = "(max-width: 639px)";
const TABLET_BREAKPOINT = "(max-width: 1023px)";

function resolveTier(): DeviceTier {
  if (typeof window === "undefined") return "desktop";
  if (window.matchMedia(MOBILE_BREAKPOINT).matches) return "mobile";
  if (window.matchMedia(TABLET_BREAKPOINT).matches) return "tablet";
  return "desktop";
}

function subscribeTier(callback: () => void) {
  const mobileQuery = window.matchMedia(MOBILE_BREAKPOINT);
  const tabletQuery = window.matchMedia(TABLET_BREAKPOINT);
  mobileQuery.addEventListener("change", callback);
  tabletQuery.addEventListener("change", callback);
  return () => {
    mobileQuery.removeEventListener("change", callback);
    tabletQuery.removeEventListener("change", callback);
  };
}

function getTierSnapshot(): DeviceTier {
  return resolveTier();
}

function getServerTierSnapshot(): DeviceTier {
  return "desktop";
}

function useDeviceTier(): DeviceTier {
  return useSyncExternalStore(
    subscribeTier,
    getTierSnapshot,
    getServerTierSnapshot,
  );
}

const RADIUS_TIERS: Record<DeviceTier, { wall: number; top: number }> = {
  desktop: { wall: 8, top: 6.5 },
  tablet: { wall: 7, top: 5.5 },
  mobile: { wall: 5.5, top: 4 },
};

const NOISE_OPACITY_TIERS: Record<DeviceTier, { wall: number; top: number }> = {
  desktop: { wall: 0.05, top: 0.06 },
  tablet: { wall: 0.05, top: 0.06 },
  mobile: { wall: 0.045, top: 0.05 },
};

const NOISE_SIZE_TIERS: Record<DeviceTier, { wall: number; top: number }> = {
  desktop: { wall: 90, top: 40 },
  tablet: { wall: 68, top: 30 },
  mobile: { wall: 48, top: 22 },
};

interface RowSculpt {
  insetTop: number;
  insetSide: number;
  insetBottom: number;
}

const ROW_SCULPT_TIERS: Record<DeviceTier, RowSculpt[]> = {
  desktop: [
    { insetTop: 4, insetSide: 4.5, insetBottom: 11 },
    { insetTop: 4, insetSide: 4.5, insetBottom: 9.5 },
    { insetTop: 4, insetSide: 4.5, insetBottom: 8.5 },
    { insetTop: 4, insetSide: 4.5, insetBottom: 9 },
    { insetTop: 3.5, insetSide: 4, insetBottom: 7 },
  ],
  tablet: [
    { insetTop: 3.2, insetSide: 3.6, insetBottom: 8.8 },
    { insetTop: 3.2, insetSide: 3.6, insetBottom: 7.6 },
    { insetTop: 3.2, insetSide: 3.6, insetBottom: 6.8 },
    { insetTop: 3.2, insetSide: 3.6, insetBottom: 7.2 },
    { insetTop: 2.8, insetSide: 3.2, insetBottom: 5.6 },
  ],
  mobile: [
    { insetTop: 2.2, insetSide: 2.4, insetBottom: 5.8 },
    { insetTop: 2.2, insetSide: 2.4, insetBottom: 5 },
    { insetTop: 2.2, insetSide: 2.4, insetBottom: 4.4 },
    { insetTop: 2.2, insetSide: 2.4, insetBottom: 4.7 },
    { insetTop: 2, insetSide: 2.2, insetBottom: 3.6 },
  ],
};

const LEGEND_SHARED = {
  shiftTopOffset: "13%",
  shiftLeftOffset: "18%",
  primaryBottomOffset: "14.5%",
  primaryLeftOffset: "0.85em",

  opticalCenterShift: "1.4%",
  shiftOpacity: 0.66,
  primaryOpacity: 0.96,
} as const;

const LEGEND_FONT_TIERS: Record<
  DeviceTier,
  { shift: string; normal: string; small: string }
> = {
  desktop: {
    shift: "clamp(0.46rem, 0.74vw, 0.58rem)",
    normal: "clamp(0.74rem, 1.38vw, 0.95rem)",
    small: "clamp(0.56rem, 1.02vw, 0.7rem)",
  },
  tablet: {
    shift: "clamp(0.48rem, 1.12vw, 0.58rem)",
    normal: "clamp(0.7rem, 2.05vw, 0.86rem)",
    small: "clamp(0.55rem, 1.58vw, 0.68rem)",
  },
  mobile: {
    shift: "clamp(0.43rem, 2.05vw, 0.51rem)",
    normal: "clamp(0.42rem, 2.1vw, 0.54rem)",
    small: "clamp(0.36rem, 1.8vw, 0.46rem)",
  },
};

const CONTACT_SHADOW_TIERS: Record<DeviceTier, string> = {
  desktop:
    "0 0.5px 0.5px rgba(12,8,4,0.14), 0 2px 3px rgba(12,8,4,0.1), 0 5px 9px rgba(12,8,4,0.07), 0 10px 16px rgba(12,8,4,0.045)",

  tablet:
    "0 0.4px 0.4px rgba(12,8,4,0.14), 0 1.5px 2.2px rgba(12,8,4,0.1), 0 3.5px 6px rgba(12,8,4,0.07), 0 6.5px 10px rgba(12,8,4,0.04)",
  mobile:
    "0 0.3px 0.3px rgba(12,8,4,0.13), 0 1px 1.6px rgba(12,8,4,0.1), 0 2.2px 4px rgba(12,8,4,0.06)",
};

const KEY_HEIGHT_TIERS: Record<DeviceTier, string> = {
  desktop: "clamp(2.15rem, min(4.15vw, 7.5vh), 2.95rem)",
  tablet: "clamp(1.95rem, min(5.4vw, 7vh), 2.6rem)",
  mobile: "clamp(1.75rem, min(8vw, 6vh), 2.2rem)",
};

const KEY_GAP_TIERS: Record<DeviceTier, string> = {
  desktop: "3px",
  tablet: "2.5px",
  mobile: "2px",
};

const CASE_TIERS: Record<
  DeviceTier,
  {
    caseRadius: string;
    bezelRadius: string;
    casePadding: string;
    bezelPadding: string;
  }
> = {
  desktop: {
    caseRadius: "0.32rem",
    bezelRadius: "0.24rem",
    casePadding: "1.15% 1.3%",
    bezelPadding: "0.28%",
  },
  tablet: {
    caseRadius: "0.3rem",
    bezelRadius: "0.22rem",
    casePadding: "1.3% 1.5%",
    bezelPadding: "0.32%",
  },
  mobile: {
    caseRadius: "0.26rem",
    bezelRadius: "0.2rem",
    casePadding: "1.6% 1.9%",
    bezelPadding: "0.4%",
  },
};

const MOBILE_LABEL_OVERRIDES: Record<string, string> = {
  backspace: "⌫",
  caps: "Caps",
};

const KEY_STYLE_TAG = `
.kb-key {
  --tilt: 0deg;
  will-change: transform;
  contain: layout style paint;
  backface-visibility: hidden;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
  transform: translateY(0) scale(1) rotate(var(--tilt));
  transition: transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
.kb-key[data-pressed="true"] {
  transform: translateY(4.5px) scale(0.975) rotate(calc(var(--tilt) * 0.3));
  transition: transform 15ms linear;
}

@media (prefers-reduced-motion: reduce) {
  .kb-key,
  .kb-key[data-pressed="true"] {
    transition-duration: 1ms;
  }
}
`;

const MIN_VISIBLE_PRESS_MS = 55;

function usePressState(): [boolean, () => void, () => void] {
  const [pressed, setPressed] = useState(false);
  const pressedAtRef = useRef(0);
  const releaseTimeoutRef = useRef<number | null>(null);

  const clearPendingRelease = useCallback(() => {
    if (releaseTimeoutRef.current !== null) {
      window.clearTimeout(releaseTimeoutRef.current);
      releaseTimeoutRef.current = null;
    }
  }, []);

  const press = useCallback(() => {
    clearPendingRelease();
    pressedAtRef.current = performance.now();
    setPressed(true);
  }, [clearPendingRelease]);

  const release = useCallback(() => {
    const elapsed = performance.now() - pressedAtRef.current;
    const remaining = MIN_VISIBLE_PRESS_MS - elapsed;
    if (remaining > 0) {
      clearPendingRelease();
      releaseTimeoutRef.current = window.setTimeout(() => {
        releaseTimeoutRef.current = null;
        setPressed(false);
      }, remaining);
    } else {
      setPressed(false);
    }
  }, [clearPendingRelease]);

  useEffect(() => {
    return () => {
      clearPendingRelease();
    };
  }, [clearPendingRelease]);

  return [pressed, press, release];
}

const Key = memo(function Key({
  config,
  rowIndex,
  tier,
  theme,
  soundPreset,
  soundVolume,
  soundMuted,
  registerTrigger,
  onActivate,
  onDeactivate,
}: {
  config: KeyConfig;
  rowIndex: number;
  tier: DeviceTier;
  theme: KeyboardTheme;
  soundPreset: KeyboardPresetId;
  soundVolume: number;
  soundMuted: boolean;
  registerTrigger: (id: string, trigger: KeyTrigger) => () => void;
  onActivate: (id: string) => void;
  onDeactivate: (id: string) => void;
}) {
  const { id, label, shiftLabel, width = 1, align = "center", small } = config;
  const [pointerPressed, pressPointer, releasePointer] = usePressState();
  const [physicallyPressed, pressPhysical, releasePhysical] = usePressState();
  const sculptRows = ROW_SCULPT_TIERS[tier];
  const sculpt = sculptRows[rowIndex] ?? sculptRows[1];
  const radius = RADIUS_TIERS[tier];
  const noiseOpacity = NOISE_OPACITY_TIERS[tier];
  const noiseSize = NOISE_SIZE_TIERS[tier];
  const legendFont = LEGEND_FONT_TIERS[tier];
  const contactShadow = CONTACT_SHADOW_TIERS[tier];
  const keyHeight = KEY_HEIGHT_TIERS[tier];
  const displayLabel =
    tier === "mobile" ? (MOBILE_LABEL_OVERRIDES[id] ?? label) : label;
  const pressed = pointerPressed || physicallyPressed;
  const variance = useMemo(() => getKeyVariance(id, small), [id, small]);

  const primaryAlign = align;

  useEffect(() => {
    return registerTrigger(id, {
      press: pressPhysical,
      release: releasePhysical,
    });
  }, [id, registerTrigger, pressPhysical, releasePhysical]);

  const layers = useMemo(() => {
    const insetTRBL = `${sculpt.insetTop}px ${sculpt.insetSide}px ${sculpt.insetBottom}px ${sculpt.insetSide}px`;
    const [w0, w1, w2, w3, w4] = theme.wallStops;
    const ringColor = hexToRgba(theme.legend, 0.26);
    const ringColorPressed = hexToRgba(theme.legend, 0.34);
    return {
      insetTRBL,

      wallGradient: `linear-gradient(180deg, ${shiftLightness(
        w0,
        variance.lightnessShift,
      )} 0%, ${shiftLightness(
        w1,
        variance.lightnessShift,
      )} 18%, ${shiftLightness(w2, variance.lightnessShift)} 46%, ${shiftLightness(
        w3,
        variance.lightnessShift * 0.7,
      )} 78%, ${shiftLightness(w4, variance.lightnessShift * 0.5)} 100%)`,
      wallFilter: `hue-rotate(${variance.hueShift}deg)`,
      wallNoisePosition: `${variance.specularShiftX}px ${variance.specularShiftY}px`,

      wallShadow: `inset 0 1px 0 rgba(255,255,255,0.4), inset 0.6px 0.4px 0 rgba(255,255,255,0.14), inset 0 -1.5px 2px rgba(15,9,4,0.16), inset 0 0 0 0.5px rgba(15,9,4,0.06)`,

      topGradient: `radial-gradient(115% 125% at ${23 + variance.specularShiftX * 0.4}% 9%, rgba(255,255,255,${
        0.4 - variance.wearAmount * 0.06
      }), rgba(255,255,255,0) 44%), radial-gradient(150% 120% at 50% 118%, rgba(15,9,4,${
        0.07 + variance.wearAmount * 0.02
      }), transparent 60%), ${shiftLightness(theme.keycapBase, variance.lightnessShift * 0.6)}`,
      topFilter: `hue-rotate(${variance.hueShift * 0.4}deg)`,
      topNoisePosition: `${variance.specularShiftY}px ${variance.specularShiftX}px`,
      topShadow: `inset 0 0 0 0.75px ${ringColor}, inset 0 0.6px 0 rgba(255,250,238,0.4), inset 0 -0.8px 1.2px rgba(15,9,4,0.04)`,
      topShadowPressed: `inset 0 0 0 0.75px ${ringColorPressed}, inset 0 0.5px 0 rgba(255,250,238,0.22), inset 0 1px 2px rgba(15,10,5,0.1)`,
      rimOpacityUp: 0.55 * variance.rimBias,
      rimOpacityDown: 0.22 * variance.rimBias,
    };
  }, [sculpt, variance, theme]);

  const handlePress = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      pressPointer();
      onActivate(id);
      playKeySound({
        preset: soundPreset,
        category: getSoundCategory(id),
        pan: KEY_PAN[id] ?? 0,
        volume: soundVolume,
        muted: soundMuted,
      });
    },
    [id, pressPointer, onActivate, soundPreset, soundVolume, soundMuted],
  );

  const handleRelease = useCallback(() => {
    releasePointer();
    onDeactivate(id);
  }, [releasePointer, onDeactivate, id]);

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label || "Space"}
      data-pressed={pressed}
      onPointerDown={handlePress}
      onPointerUp={handleRelease}
      onPointerCancel={handleRelease}
      onPointerLeave={handleRelease}
      style={
        {
          flexGrow: width,
          flexBasis: 0,
          minWidth: 0,
          aspectRatio: tier === "mobile" ? `${width} / 1.05` : undefined,
          height: tier === "mobile" ? undefined : keyHeight,
          "--tilt": `${variance.microTilt}deg`,
        } as CSSProperties
      }
      className="kb-key relative select-none outline-none"
    >
      <span
        className="pointer-events-none absolute"
        style={{
          inset: 0,
          borderRadius: radius.wall,
          boxShadow: pressed
            ? "0 0.5px 1px rgba(15,9,4,0.2), 0 2px 4px rgba(15,9,4,0.12)"
            : contactShadow,
          transition: "box-shadow 140ms ease-out",
          zIndex: 0,
        }}
      />
      <span
        className="absolute inset-0"
        style={{
          borderRadius: radius.wall,
          background: layers.wallGradient,
          filter: layers.wallFilter,
          boxShadow: layers.wallShadow,
          zIndex: 1,
        }}
      />
      <span
        className="pointer-events-none absolute inset-0 mix-blend-overlay"
        style={{
          borderRadius: radius.wall,
          backgroundImage: `url("${PBT_NOISE_URI}")`,
          backgroundSize: `${noiseSize.wall}px ${noiseSize.wall}px`,
          backgroundPosition: layers.wallNoisePosition,
          opacity: noiseOpacity.wall * theme.keyNoiseOpacity,
          zIndex: 1,
        }}
      />
      <span
        className="absolute"
        style={{
          borderRadius: radius.top,
          inset: layers.insetTRBL,
          background: layers.topGradient,
          filter: layers.topFilter,
          boxShadow: pressed ? layers.topShadowPressed : layers.topShadow,
          transition: "box-shadow 140ms ease-out, background 140ms ease-out",
          zIndex: 3,
        }}
      />
      <span
        className="pointer-events-none absolute mix-blend-overlay"
        style={{
          borderRadius: radius.top,
          inset: layers.insetTRBL,
          backgroundImage: `url("${PBT_NOISE_URI}")`,
          backgroundSize: `${noiseSize.top}px ${noiseSize.top}px`,
          backgroundPosition: layers.topNoisePosition,
          opacity: noiseOpacity.top * theme.keyNoiseOpacity,
          zIndex: 3,
        }}
      />
      <span
        className="pointer-events-none absolute"
        style={{
          borderRadius: radius.top,
          inset: layers.insetTRBL,
          background:
            "radial-gradient(55% 50% at 26% 18%, rgba(255,252,244,0.28), transparent 70%)",
          opacity: pressed ? 0.4 : 1,
          transition: "opacity 140ms ease-out",
          zIndex: 4,
        }}
      />
      <span
        className="pointer-events-none absolute"
        style={{
          borderRadius: radius.top,
          inset: layers.insetTRBL,
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.24) 0%, transparent 14%), linear-gradient(100deg, rgba(255,255,255,0.09) 0%, transparent 9%)",
          opacity: pressed ? layers.rimOpacityDown : layers.rimOpacityUp,
          transition: "opacity 140ms ease-out",
          zIndex: 4,
        }}
      />
      <span
        className="pointer-events-none absolute inset-0"
        style={{ zIndex: 5 }}
      >
        {shiftLabel && (
          <span
            className="absolute font-medium leading-none"
            style={{
              top: `calc(${sculpt.insetTop}px + ${LEGEND_SHARED.shiftTopOffset})`,
              left: LEGEND_SHARED.shiftLeftOffset,
              fontSize: legendFont.shift,
              color: theme.legendSoft,
              opacity: LEGEND_SHARED.shiftOpacity,
              letterSpacing: "0.01em",

              textShadow:
                "0 0.4px 0 rgba(255,255,255,0.32), 0 0 0.3px rgba(35,28,18,0.3)",
            }}
          >
            {shiftLabel}
          </span>
        )}
        {label && (
          <span
            className={`absolute leading-none ${
              small ? "font-semibold" : "font-bold"
            } ${primaryAlign === "left" ? "text-left" : "text-center"}`}
            style={{
              bottom: `calc(${sculpt.insetBottom}px + ${LEGEND_SHARED.primaryBottomOffset})`,
              left:
                primaryAlign === "left"
                  ? LEGEND_SHARED.primaryLeftOffset
                  : shiftLabel
                    ? `calc(50% - ${LEGEND_SHARED.opticalCenterShift})`
                    : "50%",
              transform:
                primaryAlign === "left" ? undefined : "translateX(-50%)",
              fontSize: small ? legendFont.small : legendFont.normal,
              color: theme.legend,
              opacity: LEGEND_SHARED.primaryOpacity,
              letterSpacing: small ? "0.015em" : "-0.01em",
              textShadow:
                "0 0.4px 0 rgba(255,255,255,0.28), 0 0 0.35px rgba(30,24,16,0.35)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "clip",
              maxWidth: "100%",
            }}
          >
            {displayLabel}
          </span>
        )}
      </span>
    </button>
  );
});

const MODIFIER_FAMILIES: Array<{ modifier: string; ids: string[] }> = [
  { modifier: "Alt", ids: ["lalt", "ralt"] },
  { modifier: "Control", ids: ["lctrl"] },
  { modifier: "Shift", ids: ["lshift", "rshift"] },
  { modifier: "Meta", ids: ["lwin", "rwin"] },
];

export interface VintageKeyboardProps {
  /** Finish + sound pair. Defaults to Walnut Cream. */
  preset?: KeyboardPresetId;
  /** Master volume from 0 to 1. */
  volume?: number;
  /** Silences all key sounds without changing the visual keyboard. */
  muted?: boolean;
  /**
   * CSS selector for the one text field that should drive the keyboard.
   * Without it, physical keys are shown only when no field is focused.
   */
  captureSelector?: string;
  showIndicator?: boolean;
  /** Text shown in the indicator before any key is pressed. */
  idleLabel?: string;
  className?: string;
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

export const VintageKeyboard = ({
  preset = DEFAULT_KEYBOARD_PRESET,
  volume = 0.8,
  muted = false,
  captureSelector,
  showIndicator = true,
  idleLabel = "Press any key...",
  className = "",
}: VintageKeyboardProps) => {
  const keyTriggersRef = useRef<Record<string, KeyTrigger>>({});
  const tier = useDeviceTier();
  const caseTier = CASE_TIERS[tier];
  const gap = KEY_GAP_TIERS[tier];
  const theme = getKeyboardPreset(preset).theme;

  const registerTrigger = useCallback((id: string, trigger: KeyTrigger) => {
    keyTriggersRef.current[id] = trigger;
    return () => {
      if (keyTriggersRef.current[id] === trigger)
        delete keyTriggersRef.current[id];
    };
  }, []);

  const activeKeyIdsRef = useRef<string[]>([]);
  const [indicatorParts, setIndicatorParts] = useState<string[] | null>(null);
  const [indicatorVisible, setIndicatorVisible] = useState(true);
  const holdTimeoutRef = useRef<number | null>(null);
  const fadeTimeoutRef = useRef<number | null>(null);

  const clearIndicatorTimeouts = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (fadeTimeoutRef.current !== null) {
      window.clearTimeout(fadeTimeoutRef.current);
      fadeTimeoutRef.current = null;
    }
  }, []);

  const activateKey = useCallback(
    (id: string) => {
      clearIndicatorTimeouts();
      setIndicatorVisible(true);
      if (!activeKeyIdsRef.current.includes(id)) {
        activeKeyIdsRef.current.push(id);
      }
      setIndicatorParts(getActiveKeyParts(activeKeyIdsRef.current));
    },
    [clearIndicatorTimeouts],
  );

  const deactivateKey = useCallback(
    (id: string) => {
      if (!activeKeyIdsRef.current.includes(id)) return;
      activeKeyIdsRef.current = activeKeyIdsRef.current.filter((k) => k !== id);
      if (activeKeyIdsRef.current.length > 0) {
        setIndicatorParts(getActiveKeyParts(activeKeyIdsRef.current));
      } else {
        clearIndicatorTimeouts();
        holdTimeoutRef.current = window.setTimeout(() => {
          setIndicatorVisible(false);
          fadeTimeoutRef.current = window.setTimeout(() => {
            setIndicatorParts(null);
            setIndicatorVisible(true);
          }, 220);
        }, 550);
      }
    },
    [clearIndicatorTimeouts],
  );

  useEffect(() => {
    return () => {
      clearIndicatorTimeouts();
    };
  }, [clearIndicatorTimeouts]);

  useEffect(() => {
    // Only prime the audio engine once the browser allows it: on the first
    // pointer or key gesture anywhere on the page.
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

  useEffect(() => {
    const held = new Set<string>();

    const soundFor = (id: string) => {
      playKeySound({
        preset,
        category: getSoundCategory(id),
        pan: KEY_PAN[id] ?? 0,
        volume,
        muted,
      });
    };

    const releaseKey = (id: string) => {
      if (!held.has(id)) return;
      held.delete(id);
      keyTriggersRef.current[id]?.release();
      deactivateKey(id);
    };

    const releaseAllHeld = () => {
      held.forEach((id) => {
        keyTriggersRef.current[id]?.release();
        deactivateKey(id);
      });
      held.clear();
    };

    const reconcileModifiers = (event: KeyboardEvent) => {
      if (typeof event.getModifierState !== "function") return;
      for (const { modifier, ids } of MODIFIER_FAMILIES) {
        if (!event.getModifierState(modifier)) {
          for (const id of ids) releaseKey(id);
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      reconcileModifiers(event);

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
      // Alt is allowed because AltGr arrives as Ctrl+Alt on some keyboards.
      if (isCapture && (event.ctrlKey || event.metaKey)) return;

      if (!isCapture && (event.code === "AltLeft" || event.code === "AltRight")) {
        event.preventDefault();
      }

      const id = CODE_TO_KEY_ID[event.code];
      if (!id) return;

      if (event.repeat) {
        // Held keys (for example backspace) repeat while typing in the captured
        // field. Show and sound each repeat without leaving the key stuck down.
        if (!isCapture) return;
        keyTriggersRef.current[id]?.press();
        activateKey(id);
        soundFor(id);
        window.setTimeout(() => {
          keyTriggersRef.current[id]?.release();
          deactivateKey(id);
        }, 45);
        return;
      }

      if (held.has(id)) return;

      held.add(id);
      keyTriggersRef.current[id]?.press();
      activateKey(id);
      soundFor(id);
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      reconcileModifiers(event);

      const id = CODE_TO_KEY_ID[event.code];
      if (!id) return;
      releaseKey(id);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) releaseAllHeld();
    };

    const handleFocus = () => releaseAllHeld();

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releaseAllHeld);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseAllHeld);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [activateKey, deactivateKey, captureSelector, preset, volume, muted]);

  return (
    <div
      className={`flex w-full justify-center bg-transparent ${className}`}
    >
      <style>{KEY_STYLE_TAG}</style>
      <div
        className="flex w-full flex-col items-center"
        aria-hidden="true"
      >
        {showIndicator && (
          <div
            className="flex items-center justify-center"
            style={{
              marginBottom: "clamp(0.65rem, 2.2vw, 1.15rem)",
              minHeight: "clamp(1.6rem, 2.6vw, 1.9rem)",
              fontFamily:
                'var(--font-geist-sans, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif)',
            }}
          >
            <div
              style={{
                opacity: indicatorVisible ? 1 : 0,
                transition: "opacity 220ms ease-out",
              }}
            >
              {indicatorParts && indicatorParts.length > 0 ? (
                <div
                  className="flex items-center justify-center"
                  style={{ gap: "5px" }}
                >
                  {indicatorParts.map((part, i) => (
                    <Fragment key={`${part}-${i}`}>
                      {i > 0 && (
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 500,
                            color: "var(--ink-faint, #9c8e7e)",
                            lineHeight: 1,
                          }}
                        >
                          +
                        </span>
                      )}
                      <kbd
                        style={{
                          fontFamily: "inherit",
                          fontSize: "clamp(0.72rem, 1.3vw, 0.82rem)",
                          fontWeight: 600,
                          lineHeight: 1,
                          color: "var(--ink, #2b2119)",
                          background: "var(--paper, #fbf7f1)",
                          border: "1px solid var(--line, #dcd0bd)",
                          borderRadius: "6px",
                          padding: "5px 8px",
                          boxShadow:
                            "0 1px 0 rgba(255,255,255,0.7) inset, 0 1px 2px rgba(43,33,25,0.06)",
                          letterSpacing: "0.01em",
                        }}
                      >
                        {part}
                      </kbd>
                    </Fragment>
                  ))}
                </div>
              ) : (
                <span
                  style={{
                    fontSize: "clamp(0.8rem, 1.5vw, 0.9rem)",
                    fontWeight: 500,
                    letterSpacing: "0.01em",
                    color: "var(--ink-muted, #6f6254)",
                  }}
                >
                  {idleLabel}
                </span>
              )}
            </div>
          </div>
        )}
        <div
          style={{
            perspective: "1800px",
            width: "100%",
            maxWidth: "48rem",
          }}
        >
          <div
            className="relative w-full"
            style={{ transform: "rotateX(7deg)", transformOrigin: "50% 100%" }}
          >
            <div
              className="absolute inset-x-[16%] top-[99%] -z-10 h-1 rounded-full blur-[1.5px]"
              style={{ background: "rgba(15,10,6,0.2)" }}
            />
            <div
              className="absolute -inset-x-2 top-14 bottom-0 -z-10 rounded-[1.5rem] blur-lg"
              style={{
                background:
                  "radial-gradient(55% 70% at 50% 82%, rgba(15,10,6,0.06), transparent 72%)",
              }}
            />
            <div
              className="relative rounded-[var(--kb-case-radius)]"
              style={
                {
                  padding: caseTier.casePadding,
                  background: theme.wood
                    ? `
                linear-gradient(180deg, rgba(255,255,255,0.045) 0%, transparent 9%),
                repeating-linear-gradient(180deg, rgba(70,42,16,0.08) 0px, transparent 2px, transparent 6px, rgba(70,42,16,0.055) 8px, transparent 13px),
                linear-gradient(178deg, #ad7440 0%, #9d6636 26%, #895128 55%, #764a24 78%, #63391a 100%)
              `
                    : theme.caseGradient,
                  boxShadow: theme.wood
                    ? "0 0.5px 0 rgba(255,222,185,0.18) inset, 0 -2px 4.5px rgba(35,19,6,0.32) inset, 0.4px 0.4px 0.8px rgba(255,232,200,0.14) inset, 0 3px 6px rgba(15,8,3,0.22), 0 1px 2px rgba(15,8,3,0.2)"
                    : theme.caseShadow,
                  "--kb-case-radius": caseTier.caseRadius,
                  "--kb-bezel-radius": caseTier.bezelRadius,
                } as CSSProperties
              }
            >
              {theme.wood ? (
                <>
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      backgroundImage: `url("${WOOD_TONE_URI}")`,
                      backgroundSize: "520px 520px",
                      opacity: 0.46,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      backgroundImage: `url("${WOOD_GRAIN_URI}")`,
                      backgroundSize: "460px 460px",
                      opacity: 0.5,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      backgroundImage: `url("${WOOD_GRAIN_FINE_URI}")`,
                      backgroundSize: "300px 300px",
                      backgroundPosition: "23px 11px",
                      opacity: 0.24,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-overlay"
                    style={{
                      background:
                        "repeating-linear-gradient(179deg, rgba(255,228,192,0.065) 0px, transparent 3px, transparent 17px, rgba(45,23,7,0.1) 20px, transparent 29px), repeating-linear-gradient(183deg, rgba(255,228,192,0.032) 0px, transparent 7px, transparent 41px, rgba(45,23,7,0.055) 44px, transparent 59px)",
                      opacity: 0.58,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      backgroundImage: `url("${WOOD_PORE_URI}")`,
                      backgroundSize: "130px 130px",
                      opacity: 0.34,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-screen"
                    style={{
                      backgroundImage: `url("${WOOD_MICROSCRATCH_URI}")`,
                      backgroundSize: "620px 420px",
                      opacity: 0.5,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                    style={{
                      backgroundImage: `url("${WOOD_DENT_URI}")`,
                      backgroundSize: "100% 100%",
                      opacity: 0.28,
                    }}
                  />
                  <div
                    className="pointer-events-none absolute rounded-tl-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      left: 0,
                      top: 0,
                      width: "9%",
                      height: "18%",
                      backgroundImage: `url("${END_GRAIN_URI}")`,
                      backgroundSize: "80px 80px",
                      opacity: 0.56,
                      maskImage:
                        "radial-gradient(ellipse at top left, black, transparent 75%)",
                    }}
                  />
                  <div
                    className="pointer-events-none absolute rounded-br-[var(--kb-case-radius)] mix-blend-multiply"
                    style={{
                      right: 0,
                      bottom: 0,
                      width: "10%",
                      height: "20%",
                      backgroundImage: `url("${END_GRAIN_URI}")`,
                      backgroundSize: "80px 80px",
                      opacity: 0.5,
                      maskImage:
                        "radial-gradient(ellipse at bottom right, black, transparent 75%)",
                    }}
                  />
                </>
              ) : (
                <>
                  {theme.caseOverlay && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                      style={{
                        background: theme.caseOverlay,
                        opacity: theme.caseOverlayOpacity,
                        mixBlendMode: "overlay",
                      }}
                    />
                  )}
                  {theme.caseNoiseOpacity > 0 && (
                    <div
                      className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)] mix-blend-overlay"
                      style={{
                        backgroundImage: `url("${PBT_NOISE_URI}")`,
                        backgroundSize: "210px 210px",
                        opacity: Math.min(1, theme.caseNoiseOpacity * 8),
                      }}
                    />
                  )}
                </>
              )}

              <div
                className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                style={{
                  background:
                    "linear-gradient(112deg, transparent 30%, rgba(255,244,222,0.06) 44%, rgba(255,244,222,0.1) 49%, rgba(255,244,222,0.05) 54%, transparent 68%)",
                  mixBlendMode: "screen",
                }}
              />
              <div
                className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                style={{
                  background:
                    "radial-gradient(85% 50% at 38% -8%, rgba(255,240,210,0.15), transparent 42%)",
                }}
              />
              <div
                className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                style={{ background: theme.underGlow }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-[var(--kb-case-radius)]"
                style={{
                  height: "14%",
                  background:
                    "linear-gradient(180deg, transparent 0%, rgba(250,248,244,0.05) 100%)",
                  mixBlendMode: "screen",
                }}
              />
              <div
                className="pointer-events-none absolute inset-0 rounded-[var(--kb-case-radius)]"
                style={{
                  boxShadow: `inset 0 1px 0 ${theme.edgeLight}, inset 0 -1px 0 ${theme.edgeDark}, inset 1px 0 0 ${theme.edgeLight}, inset -1px 0 0 ${theme.edgeDark}`,
                }}
              />
              <div
                className="pointer-events-none absolute inset-[1px] rounded-[calc(var(--kb-case-radius)_-_0.06rem)] border-t border-l"
                style={{
                  borderTopColor: theme.edgeLight,
                  borderLeftColor: theme.edgeLight,
                  opacity: 0.6,
                }}
              />
              <div
                className="pointer-events-none absolute inset-[1px] rounded-[calc(var(--kb-case-radius)_-_0.06rem)] border-r border-b"
                style={{
                  borderRightColor: theme.edgeDark,
                  borderBottomColor: theme.edgeDark,
                  opacity: 0.8,
                }}
              />
              <div
                className="relative rounded-[var(--kb-bezel-radius)]"
                style={{
                  padding: caseTier.bezelPadding,
                  background: theme.bezelGradient,
                  boxShadow: theme.bezelShadow,
                }}
              >
                <div
                  className="pointer-events-none absolute inset-0 rounded-(--kb-bezel-radius)"
                  style={{
                    background: theme.bezelGlow,
                    zIndex: 0,
                  }}
                />
                <div className="relative z-10 flex flex-col" style={{ gap }}>
                  {ROWS.map((row, i) => (
                    <div key={i} className="flex" style={{ gap }}>
                      {row.map((key) => (
                        <Key
                          key={key.id}
                          config={key}
                          rowIndex={i}
                          tier={tier}
                          theme={theme}
                          soundPreset={preset}
                          soundVolume={volume}
                          soundMuted={muted}
                          registerTrigger={registerTrigger}
                          onActivate={activateKey}
                          onDeactivate={deactivateKey}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Component = VintageKeyboard;
export default VintageKeyboard;
