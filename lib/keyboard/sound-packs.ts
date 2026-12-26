export const SOUND_PACKS = [
  "nk-cream",
  "kailh-box-white",
  "glorious-panda",
  "walnut",
  "graphite",
  "typewriter",
  "chalk",
] as const;

export type SoundPackId = (typeof SOUND_PACKS)[number];

export type SoundPackGroup = "classic" | "imported";

export type SoundPack = {
  id: SoundPackId;
  name: string;
  tagline: string;
  blurb: string;
  credit: string;
  group: SoundPackGroup;
  /** Swatch colours used in the picker. */
  swatches: [string, string, string];
};

export const SOUND_PACK_LIST: SoundPack[] = [
  {
    id: "nk-cream",
    name: "NK Cream",
    tagline: "Deep, milky linear thock",
    blurb:
      "Real per-key recordings of lubed NovelKeys Cream switches, with separate spacebar, Enter and Backspace takes.",
    credit: "Sound pack by Jinwooisme",
    group: "imported",
    swatches: ["#f1e7d6", "#bfae97", "#3d342c"],
  },
  {
    id: "kailh-box-white",
    name: "Kailh Box White",
    tagline: "Bright, crisp click-bar snap",
    blurb:
      "A pool of ten Kailh Box White recordings with a snapped click and a light spring return, plus dedicated Enter and Alt samples.",
    credit: "Sound pack by edy",
    group: "imported",
    swatches: ["#f4f4f1", "#b7c7d7", "#33383f"],
  },
  {
    id: "glorious-panda",
    name: "Glorious Panda",
    tagline: "Round, tactile, low resonance",
    blurb:
      "One carefully trimmed recording of a Glorious Panda tactile switch, subtly varied in pitch and pan on every press.",
    credit: "Sound pack by Aksh Aggarwal",
    group: "imported",
    swatches: ["#e8e4dd", "#9b958a", "#2d2c2a"],
  },
  {
    id: "walnut",
    name: "Walnut thock",
    tagline: "Deep, rounded thock",
    blurb:
      "A sampled heavy-board thock tuned for the walnut finish and long reading sessions.",
    credit: "Typewright original sample and synthesis",
    group: "classic",
    swatches: ["#9d6636", "#dfd2c3", "#413e38"],
  },
  {
    id: "graphite",
    name: "Graphite click",
    tagline: "Bright, sharp click",
    blurb:
      "A crisp synthetic click with a short spring ping, matched to bead-blasted aluminium.",
    credit: "Typewright original synthesis",
    group: "classic",
    swatches: ["#2b2e33", "#c9c4ba", "#6e6b65"],
  },
  {
    id: "typewriter",
    name: "Typewriter strike",
    tagline: "Metallic strike, heavy spacebar",
    blurb:
      "A dry mechanical strike with real weight in the spacebar, like keys hitting an old platen.",
    credit: "Typewright original synthesis",
    group: "classic",
    swatches: ["#c8bca9", "#e9dfcc", "#2f2821"],
  },
  {
    id: "chalk",
    name: "Chalk tap",
    tagline: "Soft, short chiclet tap",
    blurb:
      "A restrained scissor-switch tap for quiet, late-night typing.",
    credit: "Typewright original synthesis",
    group: "classic",
    swatches: ["#d4d0c8", "#f4f1ea", "#4b4b4a"],
  },
];

export const DEFAULT_SOUND_PACK: SoundPackId = "nk-cream";

const SOUND_PACK_MAP = new Map(SOUND_PACK_LIST.map((pack) => [pack.id, pack]));

/** The four sound packs that are also the original keyboard finishes. */
export const LEGACY_SOUND_PACK_IDS = ["walnut", "graphite", "typewriter", "chalk"] as const;
export type LegacySoundPackId = (typeof LEGACY_SOUND_PACK_IDS)[number];

export function isSoundPackId(value: unknown): value is SoundPackId {
  return typeof value === "string" && SOUND_PACK_MAP.has(value as SoundPackId);
}

export function isLegacySoundPackId(value: unknown): value is LegacySoundPackId {
  return typeof value === "string" && (LEGACY_SOUND_PACK_IDS as readonly string[]).includes(value);
}

export function getSoundPack(id: SoundPackId): SoundPack {
  return SOUND_PACK_MAP.get(id) ?? SOUND_PACK_LIST[0];
}
