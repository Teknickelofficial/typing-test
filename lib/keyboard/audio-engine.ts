import {
  getSoundPack,
  isLegacySoundPackId,
  type LegacySoundPackId,
  type SoundPackId,
} from "./sound-packs";
import { withBasePath } from "@/lib/site-path";
import { WALNUT_SAMPLE } from "./walnut-sample";

export type KeySoundCategory =
  | "normal"
  | "spacebar"
  | "modifier"
  | "enter"
  | "backspace";

type LegacyCategory = "normal" | "spacebar" | "modifier";

export type PlayKeySoundOptions = {
  /** New decoupled sound pack id. */
  soundPack?: SoundPackId;
  /** Legacy alias for the original four finish/sound presets. */
  preset?: LegacySoundPackId;
  category: KeySoundCategory;
  /** Physical key code or character, used to choose per-key samples. */
  key?: string;
  /** Stereo position hint from -1 (left) to 1 (right). */
  pan?: number;
  /** Master volume from 0 to 1. */
  volume?: number;
  muted?: boolean;
};

type AudioEngine = {
  ctx: AudioContext;
  dry: GainNode;
  wet: GainNode;
  master: GainNode;
  noise: AudioBuffer;
  walnutBuffer: AudioBuffer | null;
  walnutPromise: Promise<AudioBuffer | null> | null;
  supportsPanning: boolean;
};

const WET_MIX: Record<SoundPackId, number> = {
  walnut: 0.3,
  graphite: 0.16,
  typewriter: 0.14,
  chalk: 0.06,
  "nk-cream": 0.12,
  "kailh-box-white": 0.1,
  "glorious-panda": 0.14,
};

let engine: AudioEngine | null = null;
let enginePromise: Promise<AudioEngine | null> | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function volumeCurve(volume: number): number {
  return clamp(volume, 0, 1) ** 1.5;
}

function buildNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** A very short, dark impulse response so keys sound like they sit in a case. */
function buildCaseImpulse(ctx: AudioContext): AudioBuffer {
  const duration = 0.16;
  const length = Math.max(1, Math.ceil(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 2.8);
      const raw = (Math.random() * 2 - 1) * decay;
      lp += (raw - lp) * 0.3;
      data[i] = lp;
    }
  }
  return buffer;
}

function base64ToArrayBuffer(dataUri: string): ArrayBuffer | null {
  try {
    const commaIndex = dataUri.indexOf(",");
    const base64 = commaIndex >= 0 ? dataUri.slice(commaIndex + 1) : dataUri;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  } catch {
    return null;
  }
}

async function decodeWalnutSample(ctx: AudioContext): Promise<AudioBuffer | null> {
  const arrayBuffer = base64ToArrayBuffer(WALNUT_SAMPLE);
  if (!arrayBuffer || arrayBuffer.byteLength === 0) return null;
  try {
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  }
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor: typeof AudioContext | undefined =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return Ctor ?? null;
}

async function createEngine(): Promise<AudioEngine | null> {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;

  let ctx: AudioContext;
  try {
    ctx = new Ctor({ latencyHint: "interactive" });
  } catch {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 14;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.1;

  const master = ctx.createGain();
  master.gain.value = 0.7;
  compressor.connect(master);
  master.connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 0.9;
  dry.connect(compressor);

  const wet = ctx.createGain();
  wet.gain.value = 0.25;
  const convolver = ctx.createConvolver();
  convolver.normalize = true;
  convolver.buffer = buildCaseImpulse(ctx);
  wet.connect(convolver);
  convolver.connect(compressor);

  const created: AudioEngine = {
    ctx,
    dry,
    wet,
    master,
    noise: buildNoiseBuffer(ctx, 1.2),
    walnutBuffer: null,
    walnutPromise: null,
    supportsPanning: typeof ctx.createStereoPanner === "function",
  };

  created.walnutPromise = decodeWalnutSample(ctx)
    .then((buffer) => {
      created.walnutBuffer = buffer;
      return buffer;
    })
    .catch(() => null);

  return created;
}

function getEngine(): Promise<AudioEngine | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (engine) return Promise.resolve(engine);
  if (enginePromise) return enginePromise;

  enginePromise = createEngine().then((created) => {
    if (created) {
      engine = created;
    } else {
      // Allow a later attempt (for example after a browser restores audio access).
      enginePromise = null;
    }
    return created;
  });

  return enginePromise;
}

/** Creates the audio context and decodes the bundled sample ahead of typing. */
export function warmUpAudioEngine(): void {
  if (typeof window === "undefined") return;
  void getEngine();
}

function createOutput(active: AudioEngine, panHint: number): AudioNode {
  const { ctx, dry, wet } = active;
  if (!active.supportsPanning) {
    const bus = ctx.createGain();
    bus.connect(dry);
    bus.connect(wet);
    return bus;
  }
  const panner = ctx.createStereoPanner();
  panner.pan.value = clamp(panHint + (Math.random() - 0.5) * 0.07, -1, 1);
  panner.connect(dry);
  panner.connect(wet);
  return panner;
}

type EnvelopeOptions = {
  start: number;
  peak: number;
  attack: number;
  decay: number;
};

function createEnvelope(ctx: AudioContext, options: EnvelopeOptions): GainNode {
  const { start, peak, attack, decay } = options;
  const gain = ctx.createGain();
  const safePeak = Math.max(0.0002, peak);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(safePeak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  return gain;
}

type ToneOptions = EnvelopeOptions & {
  type: OscillatorType;
  freq: number;
  endFreq?: number;
};

function playTone(ctx: AudioContext, out: AudioNode, options: ToneOptions): void {
  const { type, freq, endFreq, start, attack, decay } = options;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, endFreq),
      start + attack + decay,
    );
  }
  const gain = createEnvelope(ctx, options);
  osc.connect(gain);
  gain.connect(out);
  const end = start + attack + decay + 0.04;
  osc.start(start);
  osc.stop(end);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}

type NoiseOptions = EnvelopeOptions & {
  filterType: BiquadFilterType;
  freq: number;
  q?: number;
  rate?: number;
};

function playNoise(active: AudioEngine, out: AudioNode, options: NoiseOptions): void {
  const { ctx, noise } = active;
  const { start, attack, decay, filterType, freq, q = 0.8, rate = 1 } = options;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.playbackRate.value = rate;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(Math.max(20, freq), start);
  filter.Q.value = q;

  const gain = createEnvelope(ctx, options);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  const end = start + attack + decay + 0.03;
  source.start(start, Math.random() * 0.6);
  source.stop(end);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
}

/* -------------------------------------------------------------------------- */
/* Walnut Cream — bundled sample, with a synthesized fallback                  */
/* -------------------------------------------------------------------------- */

const WALNUT_PROFILE: Record<
  LegacyCategory,
  { rate: [number, number]; gain: number; filterHz: number | null }
> = {
  normal: { rate: [0.97, 1.04], gain: 0.85, filterHz: null },
  spacebar: { rate: [0.72, 0.78], gain: 1.0, filterHz: 1600 },
  modifier: { rate: [0.86, 0.92], gain: 0.68, filterHz: 3000 },
};

function playWalnutSample(
  active: AudioEngine,
  category: LegacyCategory,
  start: number,
  pan: number,
): void {
  const { ctx, walnutBuffer } = active;
  if (!walnutBuffer) return;

  const profile = WALNUT_PROFILE[category];
  const source = ctx.createBufferSource();
  source.buffer = walnutBuffer;
  const [minRate, maxRate] = profile.rate;
  source.playbackRate.value = minRate + Math.random() * (maxRate - minRate);

  const gain = ctx.createGain();
  gain.gain.value = profile.gain * (0.96 + Math.random() * 0.08);
  source.connect(gain);
  let tail: AudioNode = gain;

  if (profile.filterHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = profile.filterHz;
    filter.Q.value = 0.7;
    tail.connect(filter);
    tail = filter;
  }

  const output = createOutput(active, pan);
  tail.connect(output);
  source.start(start);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    tail.disconnect();
    output.disconnect();
  };
}

/** Deep, rounded thock used only if the bundled Ogg cannot be decoded. */
function playWalnutSynth(
  active: AudioEngine,
  category: LegacyCategory,
  start: number,
  pan: number,
): void {
  const { ctx } = active;
  const out = createOutput(active, pan);
  const pitch = 0.97 + Math.random() * 0.06;
  const variation = 0.93 + Math.random() * 0.12;

  if (category === "spacebar") {
    playTone(ctx, out, {
      type: "sine",
      freq: 82 * pitch,
      endFreq: 58 * pitch,
      start,
      peak: 0.95 * variation,
      attack: 0.002,
      decay: 0.16,
    });
    playNoise(active, out, {
      filterType: "lowpass",
      freq: 520,
      q: 0.6,
      start,
      peak: 0.55 * variation,
      attack: 0.002,
      decay: 0.075,
    });
    playNoise(active, out, {
      filterType: "bandpass",
      freq: 1250,
      q: 0.8,
      start,
      peak: 0.16,
      attack: 0.001,
      decay: 0.022,
    });
    return;
  }

  if (category === "modifier") {
    playTone(ctx, out, {
      type: "sine",
      freq: 136 * pitch,
      endFreq: 98 * pitch,
      start,
      peak: 0.45 * variation,
      attack: 0.002,
      decay: 0.06,
    });
    playNoise(active, out, {
      filterType: "lowpass",
      freq: 700,
      q: 0.6,
      start,
      peak: 0.26 * variation,
      attack: 0.001,
      decay: 0.035,
    });
    return;
  }

  playTone(ctx, out, {
    type: "sine",
    freq: 98 * pitch,
    endFreq: 70 * pitch,
    start,
    peak: 0.82 * variation,
    attack: 0.002,
    decay: 0.1,
  });
  playNoise(active, out, {
    filterType: "lowpass",
    freq: 560,
    q: 0.6,
    start,
    peak: 0.46 * variation,
    attack: 0.001,
    decay: 0.05,
  });
  playNoise(active, out, {
    filterType: "bandpass",
    freq: 1400,
    q: 0.9,
    start,
    peak: 0.13,
    attack: 0.001,
    decay: 0.018,
  });
}

/* -------------------------------------------------------------------------- */
/* Graphite Click — crisp click with a short spring ping                      */
/* -------------------------------------------------------------------------- */

function playGraphite(
  active: AudioEngine,
  category: LegacyCategory,
  start: number,
  pan: number,
): void {
  const { ctx } = active;
  const out = createOutput(active, pan);
  const pitch = 0.97 + Math.random() * 0.06;
  const variation = 0.93 + Math.random() * 0.12;

  const config =
    category === "spacebar"
      ? {
          clickFreq: 2400,
          clickPeak: 0.95,
          clickDecay: 0.05,
          bodyFreq: 126,
          bodyPeak: 0.55,
          bodyDecay: 0.07,
          pingFreq: 2800,
          pingPeak: 0.055,
          pingDecay: 0.12,
          pingDelay: 0.014,
        }
      : category === "modifier"
        ? {
            clickFreq: 4600,
            clickPeak: 0.48,
            clickDecay: 0.022,
            bodyFreq: 215,
            bodyPeak: 0.16,
            bodyDecay: 0.022,
            pingFreq: 4300,
            pingPeak: 0.03,
            pingDecay: 0.055,
            pingDelay: 0.01,
          }
        : {
            clickFreq: 3600,
            clickPeak: 0.78,
            clickDecay: 0.032,
            bodyFreq: 188,
            bodyPeak: 0.32,
            bodyDecay: 0.032,
            pingFreq: 3850,
            pingPeak: 0.055,
            pingDecay: 0.085,
            pingDelay: 0.012,
          };

  playNoise(active, out, {
    filterType: "bandpass",
    freq: config.clickFreq * pitch,
    q: 0.9,
    rate: 1.35,
    start,
    peak: config.clickPeak * variation,
    attack: 0.0008,
    decay: config.clickDecay,
  });
  playTone(ctx, out, {
    type: "triangle",
    freq: config.bodyFreq * pitch,
    endFreq: config.bodyFreq * pitch * 0.72,
    start,
    peak: config.bodyPeak * variation,
    attack: 0.001,
    decay: config.bodyDecay,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: config.pingFreq * pitch,
    start: start + config.pingDelay,
    peak: config.pingPeak * variation,
    attack: 0.001,
    decay: config.pingDecay,
  });
}

/* -------------------------------------------------------------------------- */
/* Ivory Typewriter — dry metallic strike with a heavy spacebar               */
/* -------------------------------------------------------------------------- */

function playTypewriter(
  active: AudioEngine,
  category: LegacyCategory,
  start: number,
  pan: number,
): void {
  const { ctx } = active;
  const out = createOutput(active, pan);
  const pitch = 0.975 + Math.random() * 0.05;
  const variation = 0.93 + Math.random() * 0.12;

  const config =
    category === "spacebar"
      ? {
          strikeFreq: 2050,
          strikePeak: 0.55,
          strikeDecay: 0.03,
          clunkFreq: 103,
          clunkPeak: 0.78,
          clunkDecay: 0.115,
          bodyPeak: 0.5,
          bodyDecay: 0.085,
          ringFreq: 1240,
          ringPeak: 0.05,
          ringDecay: 0.16,
          returnPeak: 0.2,
          returnDelay: 0.062,
          returnDecay: 0.024,
        }
      : category === "modifier"
        ? {
            strikeFreq: 4250,
            strikePeak: 0.36,
            strikeDecay: 0.013,
            clunkFreq: 192,
            clunkPeak: 0.3,
            clunkDecay: 0.04,
            bodyPeak: 0.2,
            bodyDecay: 0.028,
            ringFreq: 2750,
            ringPeak: 0.03,
            ringDecay: 0.065,
            returnPeak: 0.07,
            returnDelay: 0.05,
            returnDecay: 0.015,
          }
        : {
            strikeFreq: 3150,
            strikePeak: 0.62,
            strikeDecay: 0.02,
            clunkFreq: 152,
            clunkPeak: 0.52,
            clunkDecay: 0.068,
            bodyPeak: 0.34,
            bodyDecay: 0.05,
            ringFreq: 2140,
            ringPeak: 0.05,
            ringDecay: 0.1,
            returnPeak: 0.13,
            returnDelay: 0.052,
            returnDecay: 0.02,
          };

  // Metal typebar hitting the platen.
  playNoise(active, out, {
    filterType: "bandpass",
    freq: config.strikeFreq * pitch,
    q: 2.4,
    rate: 1.2,
    start,
    peak: config.strikePeak * variation,
    attack: 0.0006,
    decay: config.strikeDecay,
  });
  // Inharmonic ring of the typebar.
  playTone(ctx, out, {
    type: "sine",
    freq: config.ringFreq * pitch,
    start,
    peak: config.ringPeak * variation,
    attack: 0.001,
    decay: config.ringDecay,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: config.ringFreq * 1.47 * pitch,
    start,
    peak: config.ringPeak * 0.55 * variation,
    attack: 0.001,
    decay: config.ringDecay * 0.6,
  });
  // Heavy mechanical clunk underneath.
  playTone(ctx, out, {
    type: "triangle",
    freq: config.clunkFreq * pitch,
    endFreq: config.clunkFreq * pitch * 0.7,
    start,
    peak: config.clunkPeak * variation,
    attack: 0.002,
    decay: config.clunkDecay,
  });
  playNoise(active, out, {
    filterType: "lowpass",
    freq: 330 * pitch,
    q: 0.7,
    start,
    peak: config.bodyPeak * variation,
    attack: 0.002,
    decay: config.bodyDecay,
  });
  // Typebar falling back into the basket.
  playNoise(active, out, {
    filterType: "bandpass",
    freq: 1750 * pitch,
    q: 1.4,
    start: start + config.returnDelay,
    peak: config.returnPeak * variation,
    attack: 0.001,
    decay: config.returnDecay,
  });
}

/* -------------------------------------------------------------------------- */
/* Chalk Laptop — soft, short chiclet tap                                     */
/* -------------------------------------------------------------------------- */

function playChalk(
  active: AudioEngine,
  category: LegacyCategory,
  start: number,
  pan: number,
): void {
  const { ctx } = active;
  const out = createOutput(active, pan);
  const pitch = 0.97 + Math.random() * 0.06;
  const variation = 0.93 + Math.random() * 0.12;

  const config =
    category === "spacebar"
      ? {
          tapFreq: 760,
          tapPeak: 0.62,
          tapDecay: 0.036,
          tickPeak: 0.13,
          thumpFreq: 116,
          thumpPeak: 0.36,
          thumpDecay: 0.05,
        }
      : category === "modifier"
        ? {
            tapFreq: 1500,
            tapPeak: 0.3,
            tapDecay: 0.016,
            tickPeak: 0.05,
            thumpFreq: 210,
            thumpPeak: 0.12,
            thumpDecay: 0.02,
          }
        : {
            tapFreq: 1080,
            tapPeak: 0.48,
            tapDecay: 0.024,
            tickPeak: 0.09,
            thumpFreq: 158,
            thumpPeak: 0.22,
            thumpDecay: 0.03,
          };

  playNoise(active, out, {
    filterType: "bandpass",
    freq: config.tapFreq * pitch,
    q: 0.85,
    start,
    peak: config.tapPeak * variation,
    attack: 0.0008,
    decay: config.tapDecay,
  });
  playNoise(active, out, {
    filterType: "bandpass",
    freq: config.tapFreq * 3.1 * pitch,
    q: 1.2,
    start,
    peak: config.tickPeak * variation,
    attack: 0.0008,
    decay: config.tapDecay * 0.6,
  });
  playTone(ctx, out, {
    type: "sine",
    freq: config.thumpFreq * pitch,
    endFreq: config.thumpFreq * pitch * 0.8,
    start,
    peak: config.thumpPeak * variation,
    attack: 0.001,
    decay: config.thumpDecay,
  });
}

function legacyCategory(category: KeySoundCategory): LegacyCategory {
  if (category === "spacebar" || category === "modifier") return category;
  return "normal";
}

function renderLegacy(
  active: AudioEngine,
  pack: LegacySoundPackId,
  category: KeySoundCategory,
  start: number,
  pan: number,
): void {
  const legacy = legacyCategory(category);
  if (pack === "graphite") {
    playGraphite(active, legacy, start, pan);
  } else if (pack === "typewriter") {
    playTypewriter(active, legacy, start, pan);
  } else if (pack === "chalk") {
    playChalk(active, legacy, start, pan);
  } else if (active.walnutBuffer) {
    playWalnutSample(active, legacy, start, pan);
  } else {
    playWalnutSynth(active, legacy, start, pan);
  }
}

/* -------------------------------------------------------------------------- */
/* Imported real switch recordings                                            */
/* -------------------------------------------------------------------------- */

type ImportedPackId = "nk-cream" | "kailh-box-white" | "glorious-panda";

type SamplePlan = {
  url: string;
  rate: number;
  gain: number;
  filterHz?: number;
  delay?: number;
};

const sampleCache = new Map<string, Promise<AudioBuffer | null>>();

const NK_LETTERS = [
  "a", "b", "c", "e", "f", "g", "h", "i", "j", "k", "l", "m",
  "n", "o", "p", "q", "r", "s", "u", "v", "w", "x", "z",
];
const NK_MISSING: Record<string, string> = { d: "s", t: "r", y: "u" };

function sampleVariation(): number {
  return 0.97 + Math.random() * 0.06;
}

function hashKey(key: string | undefined): number {
  if (!key) return Math.floor(Math.random() * 9973);
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function keyLetter(key: string | undefined): string | null {
  if (!key) return null;
  const match = /^(?:Key)?([a-zA-Z])$/.exec(key);
  return match ? match[1].toLowerCase() : null;
}

function nkLetterFile(key: string | undefined): string {
  const letter = keyLetter(key);
  if (letter) return NK_MISSING[letter] ?? letter;
  return NK_LETTERS[hashKey(key) % NK_LETTERS.length];
}

function buildSamplePlan(
  pack: ImportedPackId,
  category: KeySoundCategory,
  key?: string,
): SamplePlan {
  if (pack === "nk-cream") {
    if (category === "spacebar") {
      return { url: "/sounds/nk-cream/space.mp3", rate: 0.95, gain: 0.95 };
    }
    if (category === "enter") {
      return { url: "/sounds/nk-cream/enter.mp3", rate: 0.99, gain: 0.92 };
    }
    if (category === "backspace") {
      return { url: "/sounds/nk-cream/backspace.mp3", rate: 1.0, gain: 0.86 };
    }
    if (category === "modifier") {
      return {
        url: `/sounds/nk-cream/${nkLetterFile(key)}.mp3`,
        rate: 0.94,
        gain: 0.72,
        filterHz: 3200,
      };
    }
    return {
      url: `/sounds/nk-cream/${nkLetterFile(key)}.mp3`,
      rate: sampleVariation(),
      gain: 0.9,
    };
  }

  if (pack === "kailh-box-white") {
    if (category === "enter") {
      return { url: "/sounds/kailh-box-white/enter.mp3", rate: 1.0, gain: 0.94 };
    }
    if (category === "modifier") {
      return { url: "/sounds/kailh-box-white/alt.mp3", rate: 0.97, gain: 0.74 };
    }
    const poolIndex = (hashKey(key) % 10) + 1;
    const file = `/sounds/kailh-box-white/key-${String(poolIndex).padStart(2, "0")}.mp3`;
    if (category === "spacebar") {
      return { url: file, rate: 0.9, gain: 1.0, filterHz: 1600 };
    }
    return { url: file, rate: sampleVariation(), gain: 0.9 };
  }

  // Glorious Panda ships as one recording; variation comes from playback rate.
  const url = "/sounds/glorious-panda/key.ogg";
  if (category === "spacebar") {
    return { url, rate: 0.85, gain: 0.96, filterHz: 1500 };
  }
  if (category === "enter") {
    return { url, rate: 0.92, gain: 0.92 };
  }
  if (category === "backspace") {
    return { url, rate: 1.04, gain: 0.84 };
  }
  if (category === "modifier") {
    return { url, rate: 1.07, gain: 0.72 };
  }
  return { url, rate: 0.96 + Math.random() * 0.1, gain: 0.9 };
}

function loadSample(active: AudioEngine, url: string): Promise<AudioBuffer | null> {
  // Every sampled pack is served from public/sounds; prefix the deployment
  // base path here so sub-path hosting (GitHub Pages) resolves the files.
  const resolvedUrl = withBasePath(url);
  const existing = sampleCache.get(resolvedUrl);
  if (existing) return existing;
  const promise = fetch(resolvedUrl)
    .then((response) => {
      if (!response.ok)
        throw new Error(`Sound sample ${resolvedUrl} failed to load`);
      return response.arrayBuffer();
    })
    .then((data) => active.ctx.decodeAudioData(data))
    .catch(() => null);
  sampleCache.set(resolvedUrl, promise);
  return promise;
}

function playPlan(
  active: AudioEngine,
  plan: SamplePlan,
  buffer: AudioBuffer,
  start: number,
  pan: number,
): void {
  const { ctx } = active;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = plan.rate * (0.985 + Math.random() * 0.03);

  const gain = ctx.createGain();
  gain.gain.value = plan.gain * (0.95 + Math.random() * 0.1);
  source.connect(gain);
  let tail: AudioNode = gain;

  if (plan.filterHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = plan.filterHz;
    filter.Q.value = 0.7;
    tail.connect(filter);
    tail = filter;
  }

  const output = createOutput(active, pan);
  tail.connect(output);
  source.start(Math.max(start, ctx.currentTime + 0.003));
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
    tail.disconnect();
    output.disconnect();
  };
}

function renderSampledKey(
  active: AudioEngine,
  pack: ImportedPackId,
  category: KeySoundCategory,
  key: string | undefined,
  start: number,
  pan: number,
): void {
  const plan = buildSamplePlan(pack, category, key);
  void loadSample(active, plan.url).then((buffer) => {
    if (!buffer) return;
    playPlan(active, plan, buffer, start, pan);
  });
}

function applyMix(
  active: AudioEngine,
  pack: SoundPackId,
  volume: number,
  time: number,
): void {
  active.master.gain.setTargetAtTime(volumeCurve(volume), time, 0.012);
  active.wet.gain.setTargetAtTime(WET_MIX[pack] ?? 0.2, time, 0.01);
}

function nudgeContext(active: AudioEngine): void {
  if (active.ctx.state === "suspended") {
    try {
      void active.ctx.resume().catch(() => undefined);
    } catch {
      // Ignore: the next user gesture will allow audio again.
    }
  }
}

function renderSound(
  active: AudioEngine,
  pack: SoundPackId,
  category: KeySoundCategory,
  key: string | undefined,
  start: number,
  pan: number,
): void {
  if (isLegacySoundPackId(pack)) {
    renderLegacy(active, pack, category, start, pan);
  } else {
    renderSampledKey(active, pack, category, key, start, pan);
  }
}

/** Warm the sample cache for a pack so its first key press is immediate. */
export function preloadSoundPack(pack: SoundPackId): void {
  if (typeof window === "undefined") return;
  if (isLegacySoundPackId(pack)) return;
  const plans: SamplePlan[] =
    pack === "nk-cream"
      ? [
          { url: "/sounds/nk-cream/a.mp3", rate: 1, gain: 1 },
          { url: "/sounds/nk-cream/space.mp3", rate: 1, gain: 1 },
          { url: "/sounds/nk-cream/enter.mp3", rate: 1, gain: 1 },
          { url: "/sounds/nk-cream/backspace.mp3", rate: 1, gain: 1 },
        ]
      : pack === "kailh-box-white"
        ? [
            { url: "/sounds/kailh-box-white/key-01.mp3", rate: 1, gain: 1 },
            { url: "/sounds/kailh-box-white/enter.mp3", rate: 1, gain: 1 },
            { url: "/sounds/kailh-box-white/alt.mp3", rate: 1, gain: 1 },
          ]
        : [{ url: "/sounds/glorious-panda/key.ogg", rate: 1, gain: 1 }];
  void getEngine().then((active) => {
    if (!active) return;
    for (const plan of plans) void loadSample(active, plan.url);
  });
}

/** Plays one key sound. Safe to call rapidly and on every keystroke. */
export function playKeySound({
  soundPack,
  preset,
  category,
  key,
  pan = 0,
  volume = 0.8,
  muted = false,
}: PlayKeySoundOptions): void {
  if (muted || typeof window === "undefined") return;
  const level = clamp(volume, 0, 1);
  if (level <= 0.002) return;
  const pack: SoundPackId = soundPack ?? preset ?? "walnut";

  void getEngine().then((active) => {
    if (!active) return;
    nudgeContext(active);
    const now = active.ctx.currentTime;
    applyMix(active, pack, level, now);
    renderSound(active, pack, category, key, now + 0.001, pan);
  });
}

/** Plays a short demo phrase for the chosen pack, ignoring the mute flag. */
export function previewKeyboardSound(
  soundPack: SoundPackId,
  volume = 0.8,
): void {
  if (typeof window === "undefined") return;
  const level = clamp(volume, 0, 1);
  if (level <= 0.002) return;

  void getEngine().then(async (active) => {
    if (!active) return;
    nudgeContext(active);
    const { ctx } = active;
    if (soundPack === "walnut" && active.walnutPromise) {
      await active.walnutPromise.catch(() => null);
    }

    const sequence: Array<{
      category: KeySoundCategory;
      key?: string;
      offset: number;
      pan: number;
    }> = [
      { category: "normal", key: "KeyA", offset: 0, pan: -0.14 },
      { category: "normal", key: "KeyS", offset: 0.09, pan: 0.04 },
      { category: "spacebar", key: "Space", offset: 0.21, pan: 0 },
      { category: "normal", key: "KeyK", offset: 0.34, pan: 0.08 },
      { category: "enter", key: "Enter", offset: 0.45, pan: 0.14 },
    ];

    // Imported packs load asynchronously; prepare them before choosing the
    // base time so the preview phrase stays evenly spaced.
    if (!isLegacySoundPackId(soundPack)) {
      const plans = sequence.map((step) => ({
        plan: buildSamplePlan(soundPack, step.category, step.key),
        step,
      }));
      const buffers = await Promise.all(
        plans.map(({ plan }) => loadSample(active, plan.url)),
      );
      const now = ctx.currentTime;
      const base = now + 0.04;
      applyMix(active, soundPack, level, base);
      plans.forEach(({ plan }, index) => {
        const buffer = buffers[index];
        if (buffer) playPlan(active, plan, buffer, base + plans[index].step.offset, plans[index].step.pan);
      });
      return;
    }

    const base = ctx.currentTime + 0.03;
    applyMix(active, soundPack, level, base);
    for (const step of sequence) {
      renderLegacy(active, soundPack, step.category, base + step.offset, step.pan);
    }
  });
}

/** Human-readable label for a sound pack, used in tests and docs. */
export function describeKeySound(soundPack: SoundPackId): string {
  return getSoundPack(soundPack).tagline;
}
