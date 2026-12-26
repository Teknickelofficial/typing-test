import {
  SOUND_PACKS,
  getSoundPack,
  type SoundPackId,
} from "./sound-packs";

/**
 * Builder switch choices. Each switch maps one-to-one to one of the seven
 * existing local sound packs — nothing extra is downloaded and the sound
 * credits stay exactly the same as on the practice page.
 */
export const SWITCH_IDS = [
  "cream-linear",
  "box-white-clicky",
  "panda-tactile",
  "walnut-thock",
  "graphite-speed",
  "typewriter-heavy",
  "chalk-scissor",
] as const;

export type SwitchId = (typeof SWITCH_IDS)[number];

export type SwitchKind = "Linear" | "Tactile" | "Clicky" | "Low-profile";

export type SwitchDef = {
  id: SwitchId;
  name: string;
  kind: SwitchKind;
  /** Actuation force in grams. */
  forceGrams: number;
  /** Total travel in millimetres. */
  travelMm: number;
  blurb: string;
  /** Existing local sound pack that voices this switch. */
  soundPack: SoundPackId;
  /** Swatch colour used on the switch card. */
  swatch: string;
};

export const SWITCH_LIST: SwitchDef[] = [
  {
    id: "cream-linear",
    name: "Cream Linear",
    kind: "Linear",
    forceGrams: 45,
    travelMm: 4.0,
    blurb:
      "Lubed linears with a deep, milky thock and a long, smooth return under every finger.",
    soundPack: "nk-cream",
    swatch: "#f1e7d6",
  },
  {
    id: "box-white-clicky",
    name: "Box White Clicky",
    kind: "Clicky",
    forceGrams: 45,
    travelMm: 3.6,
    blurb:
      "A bright click-bar snap right at the top, a light spring and a crisp, ringing return.",
    soundPack: "kailh-box-white",
    swatch: "#dfe7ee",
  },
  {
    id: "panda-tactile",
    name: "Panda Tactile",
    kind: "Tactile",
    forceGrams: 67,
    travelMm: 4.0,
    blurb:
      "A round tactile bump with low resonance and a weighted bottom-out that feels deliberate.",
    soundPack: "glorious-panda",
    swatch: "#e8e4dd",
  },
  {
    id: "walnut-thock",
    name: "Walnut Thock",
    kind: "Linear",
    forceGrams: 50,
    travelMm: 4.0,
    blurb:
      "A heavy, rounded bottom-out tuned to sound at home in a warm wooden case.",
    soundPack: "walnut",
    swatch: "#b98a5e",
  },
  {
    id: "graphite-speed",
    name: "Graphite Speed",
    kind: "Linear",
    forceGrams: 40,
    travelMm: 3.5,
    blurb:
      "Short-travel speed linears with a quick, bright click for fast hands and long sessions.",
    soundPack: "graphite",
    swatch: "#7d838c",
  },
  {
    id: "typewriter-heavy",
    name: "Typewriter Heavy",
    kind: "Tactile",
    forceGrams: 62,
    travelMm: 4.3,
    blurb:
      "A dry, weighty strike that lands like a key hitting an old platen — deliberate and loud.",
    soundPack: "typewriter",
    swatch: "#c8bca9",
  },
  {
    id: "chalk-scissor",
    name: "Chalk Scissor",
    kind: "Low-profile",
    forceGrams: 35,
    travelMm: 1.8,
    blurb:
      "A short, soft scissor-style tap for quiet late-night typing on a slim deck.",
    soundPack: "chalk",
    swatch: "#e2ddd3",
  },
];

export const DEFAULT_SWITCH_ID: SwitchId = "cream-linear";

const SWITCH_MAP = new Map(SWITCH_LIST.map((entry) => [entry.id, entry]));

export function isSwitchId(value: unknown): value is SwitchId {
  return typeof value === "string" && SWITCH_MAP.has(value as SwitchId);
}

export function getSwitch(id: string | undefined): SwitchDef {
  return (id && SWITCH_MAP.get(id as SwitchId)) || SWITCH_LIST[0];
}

/** The local sound pack a switch previews and plays. */
export function soundPackForSwitch(id: string | undefined): SoundPackId {
  return getSwitch(id).soundPack;
}

export function switchSoundName(id: string | undefined): string {
  return getSoundPack(getSwitch(id).soundPack).name;
}

/** Every switch points at a distinct existing sound pack, as a full bijection. */
export const SWITCH_SOUND_MAP: Record<SwitchId, SoundPackId> = SWITCH_LIST.reduce(
  (map, entry) => {
    map[entry.id] = entry.soundPack;
    return map;
  },
  {} as Record<SwitchId, SoundPackId>,
);

export const SWITCHES_COVER_ALL_PACKS =
  SWITCH_LIST.length === SOUND_PACKS.length &&
  new Set(SWITCH_LIST.map((entry) => entry.soundPack)).size === SOUND_PACKS.length;
