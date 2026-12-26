import {
  getKeyboardModel,
  isKeyboardModelId,
  type CaseFinish,
  type CaseMaterial,
  type CaseShape,
  type KeyboardLayoutKind,
  type KeyboardModel,
  type KeyboardModelId,
  type KeycapFinish,
  type KeycapProfile,
  type LegendStyle,
  type PlateMaterial,
  type SubLegendStyle,
} from "./models";
import { getSoundPack } from "./sound-packs";
import {
  DEFAULT_SWITCH_ID,
  SWITCH_LIST,
  getSwitch,
  isSwitchId,
  type SwitchId,
} from "./switches";

/**
 * Keyboard Builder data model.
 *
 * A build is a small, validated, versioned description of a custom board:
 * layout + hardware base (from one of the ten existing presets), case shape,
 * finish and colour, keycap profile / legends / colour roles / per-key paints,
 * plate material, switch choice and the cutaway view. `resolveBuildModel`
 * turns it into the `KeyboardModel` the 3D scene already understands.
 */

export const KEYBOARD_BUILD_STORAGE_KEY = "typewright:keyboard-build:v1";
export const KEYBOARD_BUILD_VERSION = 1 as const;

/* ------------------------------- Layouts -------------------------------- */

export const BUILD_LAYOUTS: readonly KeyboardLayoutKind[] = ["tkl", "75", "full"];

export const LAYOUT_LABELS: Record<KeyboardLayoutKind, string> = {
  "75": "75%",
  tkl: "TKL",
  full: "Full-size",
};

export const LAYOUT_BLURBS: Record<KeyboardLayoutKind, string> = {
  "75": "Compact 75% layout — function row, no numpad.",
  tkl: "Tenkeyless — function row and navigation cluster, no numpad.",
  full: "Full-size — adds the numpad for numbers and shortcuts.",
};

/* ------------------------------ Option catalog --------------------------- */

export const CASE_SHAPES: readonly CaseShape[] = ["rounded", "angular"];
export const CASE_FINISHES: readonly CaseFinish[] = ["matte", "brushed", "gloss"];
export const KEYCAP_PROFILE_IDS: readonly KeycapProfile[] = [
  "cherry",
  "oem",
  "sa",
  "low",
];
export const LEGEND_STYLE_IDS: readonly LegendStyle[] = ["centered", "corner"];
export const SUB_LEGEND_IDS: readonly SubLegendStyle[] = [
  "none",
  "greek",
  "cyrillic",
];
export const KEYCAP_FINISH_IDS: readonly KeycapFinish[] = ["matte", "gloss"];
export const PLATE_MATERIAL_IDS: readonly PlateMaterial[] = [
  "alu",
  "brass",
  "pcb",
  "fr4",
];

export type KeycapProfileDef = {
  id: KeycapProfile;
  label: string;
  blurb: string;
};

export const KEYCAP_PROFILE_DEFS: KeycapProfileDef[] = [
  {
    id: "cherry",
    label: "Cherry",
    blurb: "Medium height, gentle sculpt, classic dished top.",
  },
  {
    id: "oem",
    label: "OEM",
    blurb: "Taller, more steeply stepped rows for a chunky feel.",
  },
  {
    id: "sa",
    label: "SA Tall",
    blurb: "Tall, rounded, spherical dish — the loudest silhouette.",
  },
  {
    id: "low",
    label: "Low-profile",
    blurb: "Slim, nearly flat caps with a short travel look.",
  },
];

export const CASE_SHAPE_LABELS: Record<CaseShape, string> = {
  rounded: "Rounded bevel",
  angular: "Angular chamfer",
};

export const CASE_FINISH_LABELS: Record<CaseFinish, string> = {
  matte: "Matte",
  brushed: "Brushed",
  gloss: "Gloss",
};

export const KEYCAP_FINISH_LABELS: Record<KeycapFinish, string> = {
  matte: "Matte PBT",
  gloss: "Gloss clear coat",
};

export const LEGEND_STYLE_LABELS: Record<LegendStyle, string> = {
  centered: "Centred",
  corner: "Corner + big alpha",
};

export const SUB_LEGEND_LABELS: Record<SubLegendStyle, string> = {
  none: "None",
  greek: "Greek",
  cyrillic: "Cyrillic",
};

export const CASE_MATERIAL_LABELS: Record<CaseMaterial, string> = {
  metal: "Metal",
  wood: "Wood",
  lacquer: "Lacquer",
};

export type PlateMaterialDef = {
  id: PlateMaterial;
  label: string;
  color: string;
  swatch: string;
  blurb: string;
};

export const PLATE_MATERIALS: Record<PlateMaterial, PlateMaterialDef> = {
  alu: {
    id: "alu",
    label: "Aluminium",
    color: "#3b3f46",
    swatch: "#3b3f46",
    blurb: "Bead-blasted dark aluminium.",
  },
  brass: {
    id: "brass",
    label: "Brass",
    color: "#b08a50",
    swatch: "#b08a50",
    blurb: "Warm machined brass with a mirror polish.",
  },
  pcb: {
    id: "pcb",
    label: "Black PCB",
    color: "#15171b",
    swatch: "#15171b",
    blurb: "Matte black circuit board.",
  },
  fr4: {
    id: "fr4",
    label: "White FR4",
    color: "#e6dfd2",
    swatch: "#e6dfd2",
    blurb: "Pale woven fibreglass plate.",
  },
};

/** Curated swatches offered next to every colour picker. */
export const COLOR_SWATCHES: string[] = [
  "#17181b",
  "#2c2f34",
  "#b9b3a8",
  "#e7e0d4",
  "#7b4c2a",
  "#1c2740",
  "#4a1f1d",
  "#d8a23a",
  "#f26a2e",
  "#3f6b5c",
];

/* --------------------------------- Colors -------------------------------- */

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Accepts #rgb / #rrggbb (with or without #) and returns lowercase #rrggbb. */
export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const raw = value.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return `#${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) return `#${raw.toLowerCase()}`;
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  return [
    parseInt(raw.slice(0, 2), 16),
    parseInt(raw.slice(2, 4), 16),
    parseInt(raw.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const part = (value: number) =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Mixes colour `a` toward colour `b` by `amount` (0..1). */
export function mixHex(a: string, b: string, amount: number): string {
  const t = clamp01(amount);
  const [ar, ag, ab] = hexToRgb(normalizeHex(a, "#000000"));
  const [br, bg, bb] = hexToRgb(normalizeHex(b, "#ffffff"));
  return rgbToHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/* ------------------------------- Build type ------------------------------ */

export type KeycapColors = {
  alpha: string;
  modifier: string;
  accent: string;
  legend: string;
};

export type KeyboardBuild = {
  version: typeof KEYBOARD_BUILD_VERSION;
  layout: KeyboardLayoutKind;
  /** Which of the ten preset boards supplies hardware features (knobs, OLED, wrist rest, accent keys). */
  basePreset: KeyboardModelId;
  caseShape: CaseShape;
  caseFinish: CaseFinish;
  caseMaterial: CaseMaterial;
  caseColor: string;
  plateMaterial: PlateMaterial;
  keycaps: {
    profile: KeycapProfile;
    finish: KeycapFinish;
    legendStyle: LegendStyle;
    subLegends: SubLegendStyle;
    alpha: string;
    modifier: string;
    accent: string;
    legend: string;
    /** Per-key paint overrides: key code -> hex colour. */
    painted: Record<string, string>;
  };
  switchId: SwitchId;
  /** Transparent caps revealing switch housings and stems. */
  cutaway: boolean;
};

/* ------------------------------ Colorways -------------------------------- */

export type ColorwayId =
  | "midnight-navy"
  | "graphite-signal"
  | "retro-1976"
  | "ivory-desk"
  | "terminal-moss"
  | "oxblood-brass";

export type Colorway = {
  id: ColorwayId;
  name: string;
  blurb: string;
  swatches: [string, string, string];
  caseColor: string;
  caseFinish: CaseFinish;
  plateMaterial: PlateMaterial;
  alpha: string;
  modifier: string;
  accent: string;
  legend: string;
  legendStyle: LegendStyle;
  subLegends: SubLegendStyle;
  keycapFinish: KeycapFinish;
};

export const COLORWAYS: Colorway[] = [
  {
    id: "midnight-navy",
    name: "Midnight Navy",
    blurb: "Navy alphas, charcoal mods, mustard accents and Greek sub-legends.",
    swatches: ["#1c2740", "#262a31", "#d8a23a"],
    caseColor: "#b9b3a8",
    caseFinish: "matte",
    plateMaterial: "pcb",
    alpha: "#1c2740",
    modifier: "#262a31",
    accent: "#d8a23a",
    legend: "#f3ead6",
    legendStyle: "corner",
    subLegends: "greek",
    keycapFinish: "matte",
  },
  {
    id: "graphite-signal",
    name: "Graphite Signal",
    blurb: "Bead-blasted graphite with a single signal-orange accent family.",
    swatches: ["#2a2d33", "#17191d", "#f26a2e"],
    caseColor: "#1b1c20",
    caseFinish: "brushed",
    plateMaterial: "alu",
    alpha: "#2a2d33",
    modifier: "#181a1e",
    accent: "#f26a2e",
    legend: "#f4efe6",
    legendStyle: "centered",
    subLegends: "none",
    keycapFinish: "matte",
  },
  {
    id: "retro-1976",
    name: "1976 Retro",
    blurb: "Cream alphas, cocoa mods, burnt-orange accents and a brass plate.",
    swatches: ["#e8dcc6", "#8c5a3c", "#c8452c"],
    caseColor: "#d9cfbd",
    caseFinish: "matte",
    plateMaterial: "brass",
    alpha: "#e8dcc6",
    modifier: "#8c5a3c",
    accent: "#c8452c",
    legend: "#3a2e25",
    legendStyle: "centered",
    subLegends: "none",
    keycapFinish: "matte",
  },
  {
    id: "ivory-desk",
    name: "Ivory Desk",
    blurb: "Warm ivory caps, moss-green accents and a pale woven plate.",
    swatches: ["#f3eee6", "#d9d1c3", "#3f6b5c"],
    caseColor: "#e7e0d4",
    caseFinish: "matte",
    plateMaterial: "fr4",
    alpha: "#f3eee6",
    modifier: "#d9d1c3",
    accent: "#3f6b5c",
    legend: "#3a352f",
    legendStyle: "centered",
    subLegends: "none",
    keycapFinish: "matte",
  },
  {
    id: "terminal-moss",
    name: "Terminal Moss",
    blurb: "Forest-green caps, phosphor-green legends and a dark PCB.",
    swatches: ["#26332c", "#1b2620", "#b8e986"],
    caseColor: "#2e3a33",
    caseFinish: "matte",
    plateMaterial: "pcb",
    alpha: "#26332c",
    modifier: "#1b2620",
    accent: "#b8e986",
    legend: "#d9f2c4",
    legendStyle: "corner",
    subLegends: "none",
    keycapFinish: "matte",
  },
  {
    id: "oxblood-brass",
    name: "Oxblood Brass",
    blurb: "Lacquered oxblood case, smoke caps and a polished brass plate.",
    swatches: ["#2d2320", "#1d1715", "#c79a52"],
    caseColor: "#4a1f1d",
    caseFinish: "gloss",
    plateMaterial: "brass",
    alpha: "#2d2320",
    modifier: "#1d1715",
    accent: "#c79a52",
    legend: "#f0e2c8",
    legendStyle: "corner",
    subLegends: "cyrillic",
    keycapFinish: "gloss",
  },
];

const COLORWAY_MAP = new Map(COLORWAYS.map((entry) => [entry.id, entry]));

export function getColorway(id: ColorwayId): Colorway {
  return COLORWAY_MAP.get(id) ?? COLORWAYS[0];
}

/* --------------------------- Preset hardware map -------------------------- */

export type PresetStyle = {
  caseShape: CaseShape;
  caseFinish: CaseFinish;
  caseMaterial: CaseMaterial;
  plateMaterial: PlateMaterial;
  switchId: SwitchId;
  keycapFinish: KeycapFinish;
};

export const PRESET_STYLES: Record<KeyboardModelId, PresetStyle> = {
  "dual-knob": {
    caseShape: "angular",
    caseFinish: "brushed",
    caseMaterial: "metal",
    plateMaterial: "pcb",
    switchId: "graphite-speed",
    keycapFinish: "matte",
  },
  walnut: {
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: "wood",
    plateMaterial: "pcb",
    switchId: "walnut-thock",
    keycapFinish: "matte",
  },
  graphite: {
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: "metal",
    plateMaterial: "pcb",
    switchId: "graphite-speed",
    keycapFinish: "matte",
  },
  typewriter: {
    caseShape: "rounded",
    caseFinish: "gloss",
    caseMaterial: "lacquer",
    plateMaterial: "pcb",
    switchId: "typewriter-heavy",
    keycapFinish: "gloss",
  },
  chalk: {
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: "lacquer",
    plateMaterial: "alu",
    switchId: "chalk-scissor",
    keycapFinish: "matte",
  },
  "wooting-80he": {
    caseShape: "angular",
    caseFinish: "matte",
    caseMaterial: "metal",
    plateMaterial: "pcb",
    switchId: "cream-linear",
    keycapFinish: "matte",
  },
  "keychron-q6-ultra": {
    caseShape: "rounded",
    caseFinish: "brushed",
    caseMaterial: "metal",
    plateMaterial: "pcb",
    switchId: "walnut-thock",
    keycapFinish: "matte",
  },
  "mx-keys-s": {
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: "lacquer",
    plateMaterial: "alu",
    switchId: "chalk-scissor",
    keycapFinish: "matte",
  },
  "air75-v3": {
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: "metal",
    plateMaterial: "alu",
    switchId: "chalk-scissor",
    keycapFinish: "matte",
  },
  "k70-core": {
    caseShape: "angular",
    caseFinish: "matte",
    caseMaterial: "metal",
    plateMaterial: "pcb",
    switchId: "graphite-speed",
    keycapFinish: "matte",
  },
};

/* ------------------------------- Defaults -------------------------------- */

/**
 * The Builder opens on TKL with the original Midnight Navy colourway:
 * navy alphas, charcoal modifiers, mustard accents, cream legends with
 * Greek sub-legends in the corner, a matte warm-grey case and a black PCB.
 */
export function createDefaultBuild(): KeyboardBuild {
  return {
    version: KEYBOARD_BUILD_VERSION,
    layout: "tkl",
    basePreset: "wooting-80he",
    caseShape: "rounded",
    caseFinish: "matte",
    caseMaterial: PRESET_STYLES["wooting-80he"].caseMaterial,
    caseColor: "#b9b3a8",
    plateMaterial: "pcb",
    keycaps: {
      profile: "cherry",
      finish: "matte",
      legendStyle: "corner",
      subLegends: "greek",
      alpha: "#1c2740",
      modifier: "#262a31",
      accent: "#d8a23a",
      legend: "#f3ead6",
      painted: {},
    },
    switchId: DEFAULT_SWITCH_ID,
    cutaway: false,
  };
}

/** Shared default value; never mutate — all updates return new objects. */
export const DEFAULT_KEYBOARD_BUILD: KeyboardBuild = Object.freeze(
  createDefaultBuild(),
) as KeyboardBuild;

/* ------------------------------ Preset load ------------------------------ */

/** Builds a Builder build from one of the ten classic preset boards. */
export function buildFromPreset(id: KeyboardModelId): KeyboardBuild {
  const model = getKeyboardModel(id);
  const style = PRESET_STYLES[model.id];
  const p = model.palette;
  return {
    version: KEYBOARD_BUILD_VERSION,
    layout: model.layout,
    basePreset: model.id,
    caseShape: style.caseShape,
    caseFinish: style.caseFinish,
    caseMaterial: style.caseMaterial,
    caseColor: normalizeHex(p.case, "#2c2f34"),
    plateMaterial: style.plateMaterial,
    keycaps: {
      profile: model.lowProfile ? "low" : model.roundCaps ? "sa" : "cherry",
      finish: style.keycapFinish,
      legendStyle: "centered",
      subLegends: "none",
      alpha: normalizeHex(p.keyBase, "#e7dccb"),
      modifier: normalizeHex(p.keyMod, "#d8c8b0"),
      accent: normalizeHex(p.accent, "#a4632f"),
      legend: normalizeHex(p.legend, "#423b34"),
      painted: {},
    },
    switchId: style.switchId,
    cutaway: false,
  };
}

/* ------------------------------- Sanitizing ------------------------------ */

function isKeyboardLayoutKind(value: unknown): value is KeyboardLayoutKind {
  return value === "75" || value === "tkl" || value === "full";
}

function isCaseShape(value: unknown): value is CaseShape {
  return value === "rounded" || value === "angular";
}

function isCaseFinish(value: unknown): value is CaseFinish {
  return value === "matte" || value === "brushed" || value === "gloss";
}

function isCaseMaterial(value: unknown): value is CaseMaterial {
  return value === "metal" || value === "wood" || value === "lacquer";
}

function isKeycapProfile(value: unknown): value is KeycapProfile {
  return value === "cherry" || value === "oem" || value === "sa" || value === "low";
}

function isKeycapFinish(value: unknown): value is KeycapFinish {
  return value === "matte" || value === "gloss";
}

function isLegendStyle(value: unknown): value is LegendStyle {
  return value === "centered" || value === "corner";
}

function isSubLegendStyle(value: unknown): value is SubLegendStyle {
  return value === "none" || value === "greek" || value === "cyrillic";
}

function isPlateMaterial(value: unknown): value is PlateMaterial {
  return value === "alu" || value === "brass" || value === "pcb" || value === "fr4";
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Keeps only plausible key codes mapped to clean hex colours. */
export function sanitizePaintedKeys(value: unknown): Record<string, string> {
  const record = asRecord(value);
  if (!record) return {};
  const painted: Record<string, string> = {};
  let count = 0;
  for (const [code, color] of Object.entries(record)) {
    if (count >= 400) break;
    if (!/^[A-Za-z0-9]{1,24}$/.test(code)) continue;
    if (typeof color !== "string") continue;
    const normalized = normalizeHex(color, "");
    if (!normalized) continue;
    painted[code] = normalized;
    count++;
  }
  return painted;
}

/**
 * Reads whatever is usable from unknown stored data into a complete build.
 * Unknown enums and invalid colours fall back to defaults; per-key paints are
 * kept only for plausible key codes and valid hex colours.
 */
export function sanitizeKeyboardBuild(raw: unknown): KeyboardBuild {
  const fallback = createDefaultBuild();
  const record = asRecord(raw);
  if (!record) return fallback;

  const basePreset: KeyboardModelId = isKeyboardModelId(record.basePreset)
    ? record.basePreset
    : fallback.basePreset;
  const keycapsRaw = asRecord(record.keycaps) ?? {};

  return {
    version: KEYBOARD_BUILD_VERSION,
    layout: isKeyboardLayoutKind(record.layout)
      ? record.layout
      : fallback.layout,
    basePreset,
    caseShape: isCaseShape(record.caseShape)
      ? record.caseShape
      : fallback.caseShape,
    caseFinish: isCaseFinish(record.caseFinish)
      ? record.caseFinish
      : fallback.caseFinish,
    caseMaterial: isCaseMaterial(record.caseMaterial)
      ? record.caseMaterial
      : PRESET_STYLES[basePreset].caseMaterial,
    caseColor: normalizeHex(record.caseColor, fallback.caseColor),
    plateMaterial: isPlateMaterial(record.plateMaterial)
      ? record.plateMaterial
      : fallback.plateMaterial,
    keycaps: {
      profile: isKeycapProfile(keycapsRaw.profile)
        ? keycapsRaw.profile
        : fallback.keycaps.profile,
      finish: isKeycapFinish(keycapsRaw.finish)
        ? keycapsRaw.finish
        : fallback.keycaps.finish,
      legendStyle: isLegendStyle(keycapsRaw.legendStyle)
        ? keycapsRaw.legendStyle
        : fallback.keycaps.legendStyle,
      subLegends: isSubLegendStyle(keycapsRaw.subLegends)
        ? keycapsRaw.subLegends
        : fallback.keycaps.subLegends,
      alpha: normalizeHex(keycapsRaw.alpha, fallback.keycaps.alpha),
      modifier: normalizeHex(keycapsRaw.modifier, fallback.keycaps.modifier),
      accent: normalizeHex(keycapsRaw.accent, fallback.keycaps.accent),
      legend: normalizeHex(keycapsRaw.legend, fallback.keycaps.legend),
      painted: sanitizePaintedKeys(keycapsRaw.painted),
    },
    switchId: isSwitchId(record.switchId) ? record.switchId : DEFAULT_SWITCH_ID,
    cutaway:
      typeof record.cutaway === "boolean" ? record.cutaway : fallback.cutaway,
  };
}

/** Returns null for absent / non-object values (used for the optional active build in preferences). */
export function parseKeyboardBuild(raw: unknown): KeyboardBuild | null {
  if (!asRecord(raw)) return null;
  return sanitizeKeyboardBuild(raw);
}

/* ----------------------------- Build mutations --------------------------- */

/** Paints one key with `color`, or removes its override when `color` is null. */
export function paintKey(
  build: KeyboardBuild,
  code: string,
  color: string | null,
): KeyboardBuild {
  if (!/^[A-Za-z0-9]{1,24}$/.test(code)) return build;
  const painted = { ...build.keycaps.painted };
  if (color === null) {
    if (!(code in painted)) return build;
    delete painted[code];
  } else {
    const normalized = normalizeHex(color, "");
    if (!normalized) return build;
    if (painted[code] === normalized) return build;
    painted[code] = normalized;
  }
  return { ...build, keycaps: { ...build.keycaps, painted } };
}

/** Applies a curated colourway, which resets per-key paints. */
export function applyColorway(
  build: KeyboardBuild,
  colorway: Colorway,
): KeyboardBuild {
  return {
    ...build,
    caseColor: colorway.caseColor,
    caseFinish: colorway.caseFinish,
    plateMaterial: colorway.plateMaterial,
    keycaps: {
      ...build.keycaps,
      finish: colorway.keycapFinish,
      legendStyle: colorway.legendStyle,
      subLegends: colorway.subLegends,
      alpha: colorway.alpha,
      modifier: colorway.modifier,
      accent: colorway.accent,
      legend: colorway.legend,
      painted: {},
    },
  };
}

/** The colourway whose colours all match this build, if any. */
export function matchColorway(build: KeyboardBuild): Colorway | null {
  for (const colorway of COLORWAYS) {
    if (
      build.caseColor === colorway.caseColor &&
      build.caseFinish === colorway.caseFinish &&
      build.plateMaterial === colorway.plateMaterial &&
      build.keycaps.finish === colorway.keycapFinish &&
      build.keycaps.legendStyle === colorway.legendStyle &&
      build.keycaps.subLegends === colorway.subLegends &&
      build.keycaps.alpha === colorway.alpha &&
      build.keycaps.modifier === colorway.modifier &&
      build.keycaps.accent === colorway.accent &&
      build.keycaps.legend === colorway.legend &&
      Object.keys(build.keycaps.painted).length === 0
    ) {
      return colorway;
    }
  }
  return null;
}

export function buildDisplayName(build: KeyboardBuild): string {
  const colorway = matchColorway(build);
  return `${colorway ? colorway.name : "Custom build"} · ${LAYOUT_LABELS[build.layout]}`;
}

/**
 * Picks a curated colourway plus a fresh mix of case shape, keycap profile,
 * switch and plate. Layout, hardware base and cutaway state are kept.
 */
export function randomizeBuild(
  build: KeyboardBuild,
  rng: () => number = Math.random,
): KeyboardBuild {
  const pick = <T,>(items: readonly T[]): T =>
    items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
  const colorway = pick(COLORWAYS);
  const next = applyColorway(build, colorway);
  return {
    ...next,
    caseShape: pick(CASE_SHAPES),
    plateMaterial: colorway.plateMaterial,
    keycaps: {
      ...next.keycaps,
      profile: pick(KEYCAP_PROFILE_IDS),
      finish: pick(KEYCAP_FINISH_IDS),
    },
    switchId: pick(SWITCH_LIST).id,
  };
}

/* ------------------------------ URL sharing ------------------------------ */

/** URL-safe base64 of the sanitized build JSON. */
export function encodeBuildToken(build: KeyboardBuild): string {
  const json = JSON.stringify(sanitizeKeyboardBuild(build));
  return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeBuildToken(token: string): KeyboardBuild | null {
  try {
    const padded =
      token.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (token.length % 4)) % 4);
    const parsed = JSON.parse(atob(padded)) as unknown;
    if (!asRecord(parsed)) return null;
    return sanitizeKeyboardBuild(parsed);
  } catch {
    return null;
  }
}

/* ------------------------------ Resolution ------------------------------- */

export type BuildRole = "alpha" | "modifier" | "accent";

export type ResolvedModel = KeyboardModel & {
  paintedKeys: Record<string, string>;
  customBuild: true;
};

/**
 * Resolves a build into the `KeyboardModel` consumed by the 3D scene and the
 * practice page. Hardware features (knobs, OLED, wrist rest, accent keys)
 * come from the base preset; every style field comes from the build.
 */
export function resolveBuildModel(build: KeyboardBuild): ResolvedModel {
  const hardware = getKeyboardModel(build.basePreset);
  const plate = PLATE_MATERIALS[build.plateMaterial];
  const legendSoft = mixHex(build.keycaps.legend, build.keycaps.alpha, 0.32);
  const caseEdge = mixHex(
    build.caseColor,
    "#ffffff",
    build.caseMaterial === "wood" ? 0.4 : 0.3,
  );
  const knob =
    build.caseMaterial === "wood"
      ? hardware.palette.knob
      : mixHex(build.caseColor, "#0b0c0e", 0.5);
  const glow = mixHex(build.keycaps.accent, "#ffffff", 0.28);
  const colorway = matchColorway(build);
  const switchDef = getSwitch(build.switchId);

  return {
    id: hardware.id,
    name: colorway
      ? `${colorway.name} · ${LAYOUT_LABELS[build.layout]}`
      : `Custom build · ${LAYOUT_LABELS[build.layout]}`,
    maker: "Typewright Keyboard Builder",
    tagline: `${CASE_FINISH_LABELS[build.caseFinish]} ${CASE_MATERIAL_LABELS[build.caseMaterial].toLowerCase()} case · ${switchDef.name}`,
    blurb: `${LAYOUT_LABELS[build.layout]} custom board with ${build.keycaps.profile.toUpperCase()}-profile caps and ${switchDef.name} switches.`,
    group: hardware.group,
    layout: build.layout,
    knobs: hardware.knobs,
    hasDisplay: hardware.hasDisplay,
    lowProfile: build.keycaps.profile === "low",
    roundCaps: false,
    wristRest: hardware.wristRest,
    // Custom builds always give the accent role something to colour, even when
    // the base preset only accents a single key.
    accentKeys: hardware.accentKeys.length > 0 ? hardware.accentKeys : ["Escape"],
    swatches: [build.caseColor, build.keycaps.alpha, build.keycaps.accent],
    palette: {
      case: build.caseColor,
      caseEdge,
      plate: plate.color,
      keyBase: build.keycaps.alpha,
      keyMod: build.keycaps.modifier,
      accent: build.keycaps.accent,
      legend: build.keycaps.legend,
      legendSoft,
      knob,
      knobRing: build.keycaps.accent,
      glow,
      ambient: hardware.palette.ambient,
    },
    caseShape: build.caseShape,
    caseFinish: build.caseFinish,
    caseMaterial: build.caseMaterial,
    keycapProfile: build.keycaps.profile,
    keycapFinish: build.keycaps.finish,
    legendStyle: build.keycaps.legendStyle,
    subLegends: build.keycaps.subLegends,
    plateMaterial: build.plateMaterial,
    switchId: build.switchId,
    cutaway: build.cutaway,
    paintedKeys: { ...build.keycaps.painted },
    customBuild: true,
  };
}

/** Human-readable switch + sound summary for the builder spec sheet. */
export function buildSpecLines(build: KeyboardBuild): string[] {
  const switchDef = getSwitch(build.switchId);
  const profile = KEYCAP_PROFILE_DEFS.find((p) => p.id === build.keycaps.profile);
  return [
    `${LAYOUT_LABELS[build.layout]} layout`,
    `${CASE_SHAPE_LABELS[build.caseShape]} · ${CASE_MATERIAL_LABELS[build.caseMaterial]} case · ${CASE_FINISH_LABELS[build.caseFinish]}`,
    `${profile?.label ?? build.keycaps.profile} profile · ${KEYCAP_FINISH_LABELS[build.keycaps.finish]}`,
    `${LEGEND_STYLE_LABELS[build.keycaps.legendStyle]} legends${build.keycaps.subLegends === "none" ? "" : ` · ${SUB_LEGEND_LABELS[build.keycaps.subLegends]} sub-legends`}`,
    `${PLATE_MATERIALS[build.plateMaterial].label} plate`,
    `${switchDef.name} switches → ${getSoundPack(switchDef.soundPack).name} sound pack`,
    Object.keys(build.keycaps.painted).length > 0
      ? `${Object.keys(build.keycaps.painted).length} painted key${Object.keys(build.keycaps.painted).length === 1 ? "" : "s"}`
      : "Stock keycap colours",
    build.cutaway ? "Cutaway view on — transparent caps, visible switches" : "Cutaway view off",
  ];
}
