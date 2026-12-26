export const KEYBOARD_MODELS = [
  "dual-knob",
  "walnut",
  "graphite",
  "typewriter",
  "chalk",
  "wooting-80he",
  "keychron-q6-ultra",
  "mx-keys-s",
  "air75-v3",
  "k70-core",
] as const;

export type KeyboardModelId = (typeof KEYBOARD_MODELS)[number];

export type KeyboardLayoutKind = "75" | "tkl" | "full";

export type KeyboardModelGroup = "signature" | "classic" | "rtings";

/** Keycap family: sculpted Cherry / OEM / tall SA or flat low-profile. */
export type KeycapProfile = "cherry" | "oem" | "sa" | "low";

/** Case silhouette: soft rounded bevel or crisp angular chamfer. */
export type CaseShape = "rounded" | "angular";

/** Surface treatment of the case. */
export type CaseFinish = "matte" | "brushed" | "gloss";

/** What the case is made of, which drives the procedural surface maps. */
export type CaseMaterial = "metal" | "wood" | "lacquer";

/** Legend layout: centred like classic caps, or corner + big alpha. */
export type LegendStyle = "centered" | "corner";

/** Optional second script printed on alpha keycaps. */
export type SubLegendStyle = "none" | "greek" | "cyrillic";

/** Keycap surface: soft matte PBT or gloss with a clear coat. */
export type KeycapFinish = "matte" | "gloss";

/** Switch plate under the keycaps. */
export type PlateMaterial = "alu" | "brass" | "pcb" | "fr4";

export type KeyboardPalette = {
  case: string;
  caseEdge: string;
  plate: string;
  keyBase: string;
  keyMod: string;
  accent: string;
  legend: string;
  legendSoft: string;
  knob: string;
  knobRing: string;
  glow: string;
  ambient: string;
};

export type KeyboardModel = {
  id: KeyboardModelId;
  name: string;
  maker: string;
  tagline: string;
  blurb: string;
  group: KeyboardModelGroup;
  layout: KeyboardLayoutKind;
  /** Number of rotary knobs in the top bezel. */
  knobs: 0 | 1 | 2;
  /** Whether there is an OLED strip for the live key display. */
  hasDisplay: boolean;
  lowProfile: boolean;
  roundCaps: boolean;
  wristRest: boolean;
  /** Key codes that use the accent colour. */
  accentKeys: string[];
  swatches: [string, string, string];
  palette: KeyboardPalette;
  /* --- Optional build/craft fields; absent on the fixed presets. --- */
  caseShape?: CaseShape;
  caseFinish?: CaseFinish;
  caseMaterial?: CaseMaterial;
  keycapProfile?: KeycapProfile;
  keycapFinish?: KeycapFinish;
  legendStyle?: LegendStyle;
  subLegends?: SubLegendStyle;
  plateMaterial?: PlateMaterial;
  switchId?: string;
  /** Transparent caps revealing switch housings and stems. */
  cutaway?: boolean;
  /** Per-key paint overrides (key code -> hex colour) from the Builder. */
  paintedKeys?: Record<string, string>;
  /** True when this model was resolved from a Builder build. */
  customBuild?: boolean;
};

export const KEYBOARD_MODEL_LIST: KeyboardModel[] = [
  {
    id: "dual-knob",
    name: "Typewright 75 Studio",
    maker: "Inspired by your reference board",
    tagline: "Signal orange on graphite, twin knobs",
    blurb:
      "A compact 75% studio board with a dark aluminium case, signal-orange keycaps, two knurled knobs and an OLED key display.",
    group: "signature",
    layout: "75",
    knobs: 2,
    hasDisplay: true,
    lowProfile: false,
    roundCaps: false,
    wristRest: false,
    accentKeys: [
      "Escape",
      "Tab",
      "CapsLock",
      "ShiftLeft",
      "Backspace",
      "Enter",
      "ShiftRight",
      "ControlLeft",
    ],
    swatches: ["#17181b", "#f26a2e", "#f4eee4"],
    palette: {
      case: "#17181b",
      caseEdge: "#4a4d55",
      plate: "#090a0c",
      keyBase: "#24262b",
      keyMod: "#1b1d21",
      accent: "#f26a2e",
      legend: "#f5efe5",
      legendSoft: "#aaa59c",
      knob: "#24262b",
      knobRing: "#f26a2e",
      glow: "#ff8a4a",
      ambient: "#2a1a12",
    },
  },
  {
    id: "walnut",
    name: "Walnut Cream",
    maker: "Typewright Classics",
    tagline: "Oil-finished walnut, thick cream PBT",
    blurb:
      "Warm wood grain around tall cream keycaps. A quiet, heavy desk companion for long reading sessions.",
    group: "classic",
    layout: "75",
    knobs: 0,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape"],
    swatches: ["#9d6636", "#dfd2c3", "#413e38"],
    palette: {
      case: "#7b4c2a",
      caseEdge: "#d3a16d",
      plate: "#1b1510",
      keyBase: "#e7dccb",
      keyMod: "#d8c8b0",
      accent: "#a4632f",
      legend: "#423b34",
      legendSoft: "#7e7468",
      knob: "#d8c8b0",
      knobRing: "#a4632f",
      glow: "#ffd29a",
      ambient: "#3a2818",
    },
  },
  {
    id: "graphite",
    name: "Graphite Click",
    maker: "Typewright Classics",
    tagline: "Bead-blasted graphite, cool grey caps",
    blurb:
      "A bead-blasted aluminium case with a single machined knob and crisp two-tone keycaps.",
    group: "classic",
    layout: "75",
    knobs: 1,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape"],
    swatches: ["#2b2e33", "#c9c4ba", "#6e6b65"],
    palette: {
      case: "#2c2f34",
      caseEdge: "#6f747d",
      plate: "#121418",
      keyBase: "#c9c4ba",
      keyMod: "#8c8880",
      accent: "#3f434b",
      legend: "#26272a",
      legendSoft: "#5f5f60",
      knob: "#565b63",
      knobRing: "#c9c4ba",
      glow: "#b7d0ff",
      ambient: "#1d232e",
    },
  },
  {
    id: "typewriter",
    name: "Ivory Typewriter",
    maker: "Typewright Classics",
    tagline: "Warm enamel, tall round caps",
    blurb:
      "A cream enamel slab with tall, round vintage keycaps and brass-toned accents straight off an old writing desk.",
    group: "classic",
    layout: "75",
    knobs: 0,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: true,
    wristRest: false,
    accentKeys: ["Escape", "Enter"],
    swatches: ["#d8cbb7", "#e9dfcc", "#b08a50"],
    palette: {
      case: "#d6c8b3",
      caseEdge: "#fff8ea",
      plate: "#33271e",
      keyBase: "#efe5d4",
      keyMod: "#c8b59c",
      accent: "#3a2e26",
      legend: "#30261e",
      legendSoft: "#7a6856",
      knob: "#c8b59c",
      knobRing: "#b08a50",
      glow: "#ffdba5",
      ambient: "#3b2c1d",
    },
  },
  {
    id: "chalk",
    name: "Chalk Laptop",
    maker: "Typewright Classics",
    tagline: "Pale aluminium, short quiet caps",
    blurb:
      "A low-profile silver deck with squared matte white caps. Understated, compact and quiet.",
    group: "classic",
    layout: "75",
    knobs: 0,
    hasDisplay: false,
    lowProfile: true,
    roundCaps: false,
    wristRest: false,
    accentKeys: [],
    swatches: ["#d4d0c8", "#f4f1ea", "#8a8782"],
    palette: {
      case: "#d4d0c8",
      caseEdge: "#ffffff",
      plate: "#8e8b84",
      keyBase: "#f5f2eb",
      keyMod: "#e2ddd3",
      accent: "#b9b3a8",
      legend: "#4b4b4a",
      legendSoft: "#8a8782",
      knob: "#e2ddd3",
      knobRing: "#8a8782",
      glow: "#ffffff",
      ambient: "#3a3936",
    },
  },
  {
    id: "wooting-80he",
    name: "Wooting 80HE",
    maker: "Wooting",
    tagline: "Tenkeyless esports board, Hall-effect speed",
    blurb:
      "A focused 80% tournament layout in stealth black with sharp red accents and a low, rigid frame.",
    group: "rtings",
    layout: "tkl",
    knobs: 0,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape", "Enter"],
    swatches: ["#101114", "#ff4d4d", "#d8dbe2"],
    palette: {
      case: "#111216",
      caseEdge: "#484c56",
      plate: "#07080a",
      keyBase: "#1c1e23",
      keyMod: "#15171b",
      accent: "#f24b4b",
      legend: "#eef0f5",
      legendSoft: "#8d929c",
      knob: "#26282e",
      knobRing: "#f24b4b",
      glow: "#ff4d5e",
      ambient: "#261116",
    },
  },
  {
    id: "keychron-q6-ultra",
    name: "Keychron Q6 Ultra 8K",
    maker: "Keychron",
    tagline: "Full aluminium, 100% with rotary knob",
    blurb:
      "A full-size CNC aluminium slab with a knurled knob in the top corner, dark grey caps and warm brass highlights.",
    group: "rtings",
    layout: "full",
    knobs: 1,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape"],
    swatches: ["#3a3c40", "#d9d4c7", "#c79a52"],
    palette: {
      case: "#383b40",
      caseEdge: "#8d929a",
      plate: "#141518",
      keyBase: "#d7d2c6",
      keyMod: "#4a4d52",
      accent: "#c79a52",
      legend: "#25272b",
      legendSoft: "#6c6d70",
      knob: "#24262a",
      knobRing: "#c79a52",
      glow: "#ffd18a",
      ambient: "#2f2618",
    },
  },
  {
    id: "mx-keys-s",
    name: "Logitech MX Keys S",
    maker: "Logitech",
    tagline: "Low-profile full-size, quiet scissor feel",
    blurb:
      "A sleek graphite full-size deck with low, softly dished caps, smart backlighting and a clean office silhouette.",
    group: "rtings",
    layout: "full",
    knobs: 0,
    hasDisplay: false,
    lowProfile: true,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape"],
    swatches: ["#3b3d42", "#777b82", "#f1f2f4"],
    palette: {
      case: "#45484e",
      caseEdge: "#989da5",
      plate: "#26282c",
      keyBase: "#757a82",
      keyMod: "#5b5f66",
      accent: "#3d4046",
      legend: "#f6f7f9",
      legendSoft: "#c9ccd2",
      knob: "#5b5f66",
      knobRing: "#f1f2f4",
      glow: "#e9f0ff",
      ambient: "#232832",
    },
  },
  {
    id: "air75-v3",
    name: "NuPhy Air75 V3",
    maker: "NuPhy",
    tagline: "Featherweight 75%, low-profile",
    blurb:
      "A slim 75% board with a warm-white frame, slate low caps and an electric lime accent key.",
    group: "rtings",
    layout: "75",
    knobs: 0,
    hasDisplay: false,
    lowProfile: true,
    roundCaps: false,
    wristRest: false,
    accentKeys: ["Escape", "Space"],
    swatches: ["#ece9e2", "#8e9aa8", "#c9f24d"],
    palette: {
      case: "#e9e6df",
      caseEdge: "#ffffff",
      plate: "#938f87",
      keyBase: "#f6f4ef",
      keyMod: "#9ba6b3",
      accent: "#c9f24d",
      legend: "#333942",
      legendSoft: "#67707c",
      knob: "#9ba6b3",
      knobRing: "#c9f24d",
      glow: "#e4ff8b",
      ambient: "#28301c",
    },
  },
  {
    id: "k70-core",
    name: "Corsair K70 CORE",
    maker: "Corsair",
    tagline: "Full-size gaming deck with volume dial",
    blurb:
      "An aggressive full-size gaming keyboard with a black anodised top plate, red accent keys, a volume dial and a padded wrist rest.",
    group: "rtings",
    layout: "full",
    knobs: 1,
    hasDisplay: false,
    lowProfile: false,
    roundCaps: false,
    wristRest: true,
    accentKeys: ["Escape", "ArrowUp"],
    swatches: ["#141518", "#e23a3a", "#a9adb5"],
    palette: {
      case: "#151619",
      caseEdge: "#555a63",
      plate: "#0a0b0d",
      keyBase: "#23252a",
      keyMod: "#1a1c20",
      accent: "#e23a3a",
      legend: "#f2f3f5",
      legendSoft: "#969aa3",
      knob: "#2b2e33",
      knobRing: "#e23a3a",
      glow: "#ff4c4c",
      ambient: "#2a1014",
    },
  },
];

export const DEFAULT_KEYBOARD_MODEL: KeyboardModelId = "dual-knob";

const MODEL_MAP = new Map(KEYBOARD_MODEL_LIST.map((model) => [model.id, model]));

export function isKeyboardModelId(value: unknown): value is KeyboardModelId {
  return typeof value === "string" && MODEL_MAP.has(value as KeyboardModelId);
}

export function getKeyboardModel(id: KeyboardModelId): KeyboardModel {
  return MODEL_MAP.get(id) ?? KEYBOARD_MODEL_LIST[0];
}
