export type KeyboardPresetId = "walnut" | "graphite" | "typewriter" | "chalk";

export type KeyboardTheme = {
  /** Whether to draw the layered walnut grain textures on the case. */
  wood: boolean;
  caseGradient: string;
  caseShadow: string;
  caseOverlay: string;
  caseOverlayOpacity: number;
  /** Extra material texture for plastic/enamel cases; ignored for wood. */
  caseNoiseOpacity: number;
  edgeLight: string;
  edgeDark: string;
  bezelGradient: string;
  bezelShadow: string;
  bezelGlow: string;
  keycapBase: string;
  wallStops: [string, string, string, string, string];
  legend: string;
  legendSoft: string;
  keyNoiseOpacity: number;
  /** Soft coloured light caught along the bottom of the case. */
  underGlow: string;
};

export type KeyboardPreset = {
  id: KeyboardPresetId;
  name: string;
  /** Short sound description shown under the preset name. */
  tagline: string;
  blurb: string;
  swatches: [string, string, string];
  theme: KeyboardTheme;
};

export const KEYBOARD_PRESETS: KeyboardPreset[] = [
  {
    id: "walnut",
    name: "Walnut Cream",
    tagline: "Deep, rounded thock",
    blurb: "Oil-finished walnut and thick cream PBT caps, sampled from a quiet heavy board.",
    swatches: ["#9d6636", "#dfd2c3", "#413e38"],
    theme: {
      wood: true,
      caseGradient: "",
      caseShadow: "",
      caseOverlay: "",
      caseOverlayOpacity: 0,
      caseNoiseOpacity: 0,
      edgeLight: "rgba(255,246,224,0.6)",
      edgeDark: "rgba(10,6,2,0.55)",
      bezelGradient: "linear-gradient(155deg, #15120e 0%, #0e0c08 50%, #0a0805 100%)",
      bezelShadow:
        "inset 0 2.5px 6px rgba(0,0,0,0.55), inset 0 4px 8px rgba(0,0,0,0.28), inset 0 -1px 0 rgba(255,255,255,0.04), inset 0 0.5px 0 rgba(255,255,255,0.05), inset 0 0 0 1px rgba(0,0,0,0.32), 0 1px 0 rgba(255,236,204,0.1)",
      bezelGlow: "radial-gradient(140% 60% at 44% 0%, rgba(180,120,70,0.1), transparent 45%)",
      keycapBase: "#DFD2C3",
      wallStops: ["#f0e4d1", "#e0cead", "#c8b394", "#a68e70", "#8c7458"],
      legend: "#413e38",
      legendSoft: "#726d64",
      keyNoiseOpacity: 1,
      underGlow: "radial-gradient(70% 45% at 82% 108%, rgba(255,225,180,0.05), transparent 46%)",
    },
  },
  {
    id: "graphite",
    name: "Graphite Click",
    tagline: "Bright, sharp click",
    blurb: "Bead-blasted graphite with a crisp click and a short spring ping after every press.",
    swatches: ["#2b2e33", "#c9c4ba", "#2e2d2b"],
    theme: {
      wood: false,
      caseGradient:
        "linear-gradient(178deg, #484c52 0%, #373a3f 24%, #2b2e33 52%, #212429 78%, #181a1e 100%)",
      caseShadow:
        "0 0.5px 0 rgba(255,255,255,0.18) inset, 0 -2px 4.5px rgba(0,0,0,0.4) inset, 0.4px 0.4px 0.8px rgba(255,255,255,0.16) inset, 0 3px 6px rgba(8,10,14,0.28), 0 1px 2px rgba(8,10,14,0.24)",
      caseOverlay:
        "repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0px, transparent 1px, transparent 3px, rgba(0,0,0,0.045) 4px, transparent 5px, transparent 9px)",
      caseOverlayOpacity: 0.65,
      caseNoiseOpacity: 0.06,
      edgeLight: "rgba(255,255,255,0.34)",
      edgeDark: "rgba(0,0,0,0.7)",
      bezelGradient: "linear-gradient(155deg, #131417 0%, #0c0d0f 52%, #070809 100%)",
      bezelShadow:
        "inset 0 2.5px 6px rgba(0,0,0,0.62), inset 0 4px 8px rgba(0,0,0,0.32), inset 0 -1px 0 rgba(255,255,255,0.055), inset 0 0 0 1px rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.12)",
      bezelGlow: "radial-gradient(140% 60% at 50% 0%, rgba(150,170,200,0.1), transparent 45%)",
      keycapBase: "#C9C4BA",
      wallStops: ["#e9e4da", "#cbc5b9", "#aaa499", "#878279", "#6a665f"],
      legend: "#2e2d2b",
      legendSoft: "#6e6b65",
      keyNoiseOpacity: 1,
      underGlow: "radial-gradient(70% 45% at 80% 108%, rgba(140,170,220,0.08), transparent 46%)",
    },
  },
  {
    id: "typewriter",
    name: "Ivory Typewriter",
    tagline: "Metallic strike, heavy spacebar",
    blurb: "Warm enamel and bone caps tuned to a dry mechanical strike with real weight in the spacebar.",
    swatches: ["#c8bca9", "#e9dfcc", "#2f2821"],
    theme: {
      wood: false,
      caseGradient:
        "linear-gradient(178deg, #e3dacb 0%, #d2c6b3 25%, #bca98f 54%, #a38f76 80%, #86725b 100%)",
      caseShadow:
        "0 0.5px 0 rgba(255,250,238,0.6) inset, 0 -2px 4.5px rgba(48,32,16,0.34) inset, 0.4px 0.4px 0.8px rgba(255,250,238,0.32) inset, 0 3px 6px rgba(34,22,10,0.24), 0 1px 2px rgba(34,22,10,0.2)",
      caseOverlay:
        "repeating-linear-gradient(179deg, rgba(255,250,238,0.16) 0px, transparent 2px, transparent 15px, rgba(70,45,20,0.07) 18px, transparent 26px)",
      caseOverlayOpacity: 0.6,
      caseNoiseOpacity: 0.06,
      edgeLight: "rgba(255,252,242,0.72)",
      edgeDark: "rgba(55,36,16,0.5)",
      bezelGradient: "linear-gradient(155deg, #3b3128 0%, #261e18 52%, #17110d 100%)",
      bezelShadow:
        "inset 0 2.5px 6px rgba(0,0,0,0.5), inset 0 4px 8px rgba(0,0,0,0.25), inset 0 -1px 0 rgba(255,255,255,0.06), inset 0 0 0 1px rgba(20,12,6,0.4), 0 1px 0 rgba(255,244,220,0.2)",
      bezelGlow: "radial-gradient(140% 60% at 46% 0%, rgba(215,170,100,0.12), transparent 45%)",
      keycapBase: "#E9DFCC",
      wallStops: ["#f5eee1", "#e0d4bf", "#c7b89f", "#a79780", "#887864"],
      legend: "#332b23",
      legendSoft: "#7d6d5c",
      keyNoiseOpacity: 1,
      underGlow: "radial-gradient(70% 45% at 80% 108%, rgba(255,220,160,0.08), transparent 46%)",
    },
  },
  {
    id: "chalk",
    name: "Chalk Laptop",
    tagline: "Soft, short chiclet tap",
    blurb: "Pale matte aluminium with a restrained scissor-switch tap for late, quiet sessions.",
    swatches: ["#d4d0c8", "#f4f1ea", "#4b4b4a"],
    theme: {
      wood: false,
      caseGradient:
        "linear-gradient(178deg, #f0ede7 0%, #e4e0d8 28%, #d3cec5 60%, #c1bcb2 84%, #aca79d 100%)",
      caseShadow:
        "0 0.5px 0 rgba(255,255,255,0.85) inset, 0 -2px 4.5px rgba(55,50,44,0.2) inset, 0.4px 0.4px 0.8px rgba(255,255,255,0.6) inset, 0 3px 6px rgba(40,36,30,0.14), 0 1px 2px rgba(40,36,30,0.12)",
      caseOverlay:
        "repeating-linear-gradient(90deg, rgba(255,255,255,0.16) 0px, transparent 1px, transparent 4px, rgba(60,55,48,0.035) 5px, transparent 6px, transparent 11px)",
      caseOverlayOpacity: 0.55,
      caseNoiseOpacity: 0.04,
      edgeLight: "rgba(255,255,255,0.92)",
      edgeDark: "rgba(64,58,50,0.36)",
      bezelGradient: "linear-gradient(155deg, #aaa59c 0%, #8f8a82 52%, #747068 100%)",
      bezelShadow:
        "inset 0 2px 5px rgba(30,26,22,0.4), inset 0 3px 7px rgba(30,26,22,0.16), inset 0 -1px 0 rgba(255,255,255,0.16), inset 0 0 0 1px rgba(50,45,40,0.22), 0 1px 0 rgba(255,255,255,0.35)",
      bezelGlow: "radial-gradient(140% 60% at 46% 0%, rgba(255,255,255,0.2), transparent 45%)",
      keycapBase: "#F4F1EA",
      wallStops: ["#fcfbf7", "#ece8df", "#dad5ca", "#c0baae", "#a29c91"],
      legend: "#4b4b4a",
      legendSoft: "#8a8782",
      keyNoiseOpacity: 0.85,
      underGlow: "radial-gradient(70% 45% at 80% 108%, rgba(255,255,255,0.14), transparent 46%)",
    },
  },
];

export const DEFAULT_KEYBOARD_PRESET: KeyboardPresetId = "walnut";

const PRESET_MAP = new Map(KEYBOARD_PRESETS.map((preset) => [preset.id, preset]));

export function isKeyboardPresetId(value: unknown): value is KeyboardPresetId {
  return typeof value === "string" && PRESET_MAP.has(value as KeyboardPresetId);
}

export function getKeyboardPreset(id: KeyboardPresetId): KeyboardPreset {
  return PRESET_MAP.get(id) ?? KEYBOARD_PRESETS[0];
}
