import * as THREE from "three";

/* -------------------------------------------------------------------------- */
/* Seeded, tiling noise primitives (pure, deterministic)                      */
/* -------------------------------------------------------------------------- */

export type ProceduralTextureKind =
  | "wood"
  | "brushed"
  | "bead"
  | "pbt"
  | "leather"
  | "desk";

export type ProceduralTextureRole = "normal" | "roughness" | "grain";

/** Small fast seeded PRNG (mulberry32) used for any random sampling. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic lattice hash in [0, 1). */
export function hash2(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(seed | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function wrap(n: number, period: number): number {
  return ((n % period) + period) % period;
}

/**
 * Value noise that tiles seamlessly over `periodX` × `periodY` lattice cells.
 * Input coordinates are in lattice units.
 */
export function tileValueNoise(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const x0 = wrap(xi, periodX);
  const x1 = wrap(xi + 1, periodX);
  const y0 = wrap(yi, periodY);
  const y1 = wrap(yi + 1, periodY);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  const top = a + (b - a) * xf;
  const bottom = c + (d - c) * xf;
  return top + (bottom - top) * yf;
}

/**
 * Tiling fractal noise over the unit square. `basePeriodU/V` are the lattice
 * cells across the texture at the first octave (each octave doubles them).
 * `u`, `v` are in [0, 1); output is in [0, 1].
 */
export function tileFbmAniso(
  u: number,
  v: number,
  basePeriodU: number,
  basePeriodV: number,
  seed: number,
  octaves = 4,
  gain = 0.5,
): number {
  let amplitude = 0.5;
  let total = 0;
  let norm = 0;
  for (let octave = 0; octave < octaves; octave++) {
    const pu = basePeriodU << octave;
    const pv = basePeriodV << octave;
    total +=
      amplitude *
      tileValueNoise(
        u * pu,
        v * pv,
        pu,
        pv,
        seed + octave * 101,
      );
    norm += amplitude;
    amplitude *= gain;
  }
  return total / norm;
}

export function tileFbm(
  u: number,
  v: number,
  basePeriod: number,
  seed: number,
  octaves = 4,
  gain = 0.5,
): number {
  return tileFbmAniso(u, v, basePeriod, basePeriod, seed, octaves, gain);
}

/* -------------------------------------------------------------------------- */
/* Height fields per material                                                 */
/* -------------------------------------------------------------------------- */

const TEXTURE_SIZE: Record<ProceduralTextureKind, number> = {
  wood: 256,
  brushed: 256,
  bead: 128,
  pbt: 128,
  leather: 256,
  desk: 128,
};

const TEXTURE_SEED: Record<ProceduralTextureKind, number> = {
  wood: 11,
  brushed: 23,
  bead: 37,
  pbt: 53,
  leather: 71,
  desk: 89,
};

const NORMAL_STRENGTH: Record<ProceduralTextureKind, number> = {
  wood: 5.2,
  brushed: 2.6,
  bead: 1.9,
  pbt: 1.4,
  leather: 5.0,
  desk: 1.8,
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function generateHeights(
  kind: ProceduralTextureKind,
  size: number,
): Float32Array {
  const heights = new Float32Array(size * size);
  const seed = TEXTURE_SEED[kind];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      switch (kind) {
        case "wood": {
          // Long fibres run along u; growth rings wander across v.
          const warp = tileFbm(u, v, 2, seed, 3);
          const fine = tileFbm(u, v, 4, seed + 17, 4);
          const fibres = tileFbmAniso(u, v, 2, 28, seed + 41, 3);
          const ring =
            0.5 +
            0.5 *
              Math.sin((v * 5 + warp * 1.9 + fine * 0.35) * Math.PI * 2);
          h = clamp01(ring * 0.48 + fine * 0.22 + fibres * 0.3);
          break;
        }
        case "brushed": {
          // Anisotropic hairline streaks along u plus a faint micro grain.
          const streaks = tileFbmAniso(u, v, 1, 28, seed, 4);
          const micro = tileFbmAniso(u, v, 4, 96, seed + 7, 2);
          h = clamp01(streaks * 0.68 + micro * 0.32);
          break;
        }
        case "bead": {
          // Bead-blasted aluminium: isotropic high-frequency peaks.
          h = tileFbm(u, v, 46, seed, 3);
          break;
        }
        case "pbt": {
          // Slightly coarser, drier grain for PBT keycaps.
          const coarse = tileFbm(u, v, 22, seed, 2);
          const fine = tileFbm(u, v, 64, seed + 5, 2);
          h = clamp01(coarse * 0.4 + fine * 0.6);
          break;
        }
        case "leather": {
          // Pebbled leather: soft plateaus separated by shallow creases.
          const cells = tileFbm(u, v, 9, seed, 4);
          const grain = tileFbm(u, v, 24, seed + 9, 2);
          h = clamp01(Math.pow(cells, 1.55) * 0.76 + grain * 0.24);
          break;
        }
        case "desk": {
          // Fine paper/desk tooth with a little fibre direction.
          const tooth = tileFbm(u, v, 24, seed, 3);
          const fibres = tileFbmAniso(u, v, 4, 32, seed + 3, 2);
          h = clamp01(tooth * 0.62 + fibres * 0.38);
          break;
        }
      }
      heights[y * size + x] = h;
    }
  }
  return heights;
}

/* -------------------------------------------------------------------------- */
/* Texture construction + cache                                               */
/* -------------------------------------------------------------------------- */

const heightCache = new Map<ProceduralTextureKind, Float32Array>();
const textureCache = new Map<string, THREE.DataTexture>();

let activeScopes = 0;

function getHeights(kind: ProceduralTextureKind): {
  heights: Float32Array;
  size: number;
} {
  const size = TEXTURE_SIZE[kind];
  let heights = heightCache.get(kind);
  if (!heights) {
    heights = generateHeights(kind, size);
    heightCache.set(kind, heights);
  }
  return { heights, size };
}

function buildNormalBytes(
  kind: ProceduralTextureKind,
  heights: Float32Array,
  size: number,
): Uint8Array {
  const bytes = new Uint8Array(size * size * 4);
  const strength = NORMAL_STRENGTH[kind];
  for (let y = 0; y < size; y++) {
    const ym = wrap(y - 1, size);
    const yp = wrap(y + 1, size);
    for (let x = 0; x < size; x++) {
      const xm = wrap(x - 1, size);
      const xp = wrap(x + 1, size);
      // Height gradient → tangent-space normal (three expects +Y up in green).
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * size + x) * 4;
      bytes[i] = Math.round((nx * 0.5 + 0.5) * 255);
      bytes[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      bytes[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      bytes[i + 3] = 255;
    }
  }
  return bytes;
}

function buildRoughnessBytes(
  kind: ProceduralTextureKind,
  heights: Float32Array,
  size: number,
): Uint8Array {
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const h = heights[i];
    let value = 0.8;
    switch (kind) {
      case "wood":
        value = 0.62 + 0.3 * h;
        break;
      case "brushed":
        value = 0.68 + 0.3 * h;
        break;
      case "bead":
        value = 0.72 + 0.25 * h;
        break;
      case "pbt":
        value = 0.78 + 0.2 * h;
        break;
      case "leather":
        value = 0.66 + 0.32 * h;
        break;
      case "desk":
        value = 0.8 + 0.2 * h;
        break;
    }
    const byte = Math.round(clamp01(value) * 255);
    const j = i * 4;
    bytes[j] = byte;
    bytes[j + 1] = byte;
    bytes[j + 2] = byte;
    bytes[j + 3] = 255;
  }
  return bytes;
}

function buildGrainBytes(
  kind: ProceduralTextureKind,
  heights: Float32Array,
  size: number,
): Uint8Array {
  const bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const h = heights[i];
    // Near-white albedo modulation so material.color still tints the surface.
    const value =
      kind === "wood" ? 0.7 + 0.3 * h : 0.86 + 0.14 * h;
    const byte = Math.round(clamp01(value) * 255);
    const j = i * 4;
    bytes[j] = byte;
    bytes[j + 1] = byte;
    bytes[j + 2] = byte;
    bytes[j + 3] = 255;
  }
  return bytes;
}

function createDataTexture(
  data: Uint8Array,
  size: number,
  role: ProceduralTextureRole,
  repeatX: number,
  repeatY: number,
): THREE.DataTexture {
  const texture = new THREE.DataTexture(
    data,
    size,
    size,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.colorSpace =
    role === "grain" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Returns a cached, deterministic procedural map. All textures share one
 * scope: call `acquireProceduralTextures()` once per mounted scene and run
 * the returned release function on unmount to dispose them.
 */
export function getProceduralTexture(
  kind: ProceduralTextureKind,
  role: ProceduralTextureRole,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const key = `${kind}|${role}|${repeatX.toFixed(2)}|${repeatY.toFixed(2)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { heights, size } = getHeights(kind);
  const bytes =
    role === "normal"
      ? buildNormalBytes(kind, heights, size)
      : role === "roughness"
        ? buildRoughnessBytes(kind, heights, size)
        : buildGrainBytes(kind, heights, size);
  const texture = createDataTexture(bytes, size, role, repeatX, repeatY);
  texture.name = `tw-${key}`;
  textureCache.set(key, texture);
  return texture;
}

/** Reference-counted lifetime for the shared procedural textures. */
export function acquireProceduralTextures(): () => void {
  activeScopes++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScopes = Math.max(0, activeScopes - 1);
    if (activeScopes === 0) {
      for (const texture of textureCache.values()) texture.dispose();
      textureCache.clear();
      heightCache.clear();
    }
  };
}

/** Number of textures currently generated (mostly for tests/diagnostics). */
export function proceduralTextureCount(): number {
  return textureCache.size;
}
