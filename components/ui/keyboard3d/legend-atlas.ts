import * as THREE from "three";
import type { KeyboardKey, KeyboardLayout } from "@/lib/keyboard/layouts";
import type { LegendStyle, SubLegendStyle } from "@/lib/keyboard/models";

const CELL = 96;
const COLS = 16;
const ROWS = 8;
const MAX_CELLS = COLS * ROWS;

export type LegendRect = {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
};

export type LegendAtlas = {
  texture: THREE.CanvasTexture;
  rects: Map<string, LegendRect>;
};

export type LegendAtlasOptions = {
  /** Centred classic legends or corner + big alpha. */
  style?: LegendStyle;
  /** Optional second script printed on alpha keycaps. */
  subLegends?: SubLegendStyle;
};

/** Greek uppercase sub-legends for A–Z (printed on alpha caps only). */
export const GREEK_SUB_LEGENDS: Record<string, string> = {
  A: "Α", B: "Β", C: "Γ", D: "Δ", E: "Ε", F: "Ζ", G: "Η", H: "Θ",
  I: "Ι", J: "Κ", K: "Λ", L: "Μ", M: "Ν", N: "Ξ", O: "Ο", P: "Π",
  Q: "Ρ", R: "Σ", S: "Τ", T: "Υ", U: "Φ", V: "Χ", W: "Ψ", X: "Ω",
};

/** Cyrillic uppercase sub-legends for A–Z. */
export const CYRILLIC_SUB_LEGENDS: Record<string, string> = {
  A: "А", B: "Б", C: "Ц", D: "Д", E: "Е", F: "Ф", G: "Г", H: "Х",
  I: "И", J: "Й", K: "К", L: "Л", M: "М", N: "Н", O: "О", P: "П",
  Q: "Я", R: "Р", S: "С", T: "Т", U: "У", V: "В", W: "Ш", X: "Ж",
  Y: "Ы", Z: "З",
};

export function subLegendFor(
  label: string,
  subLegends: SubLegendStyle | undefined,
): string | undefined {
  if (!label || label.length !== 1) return undefined;
  const letter = label.toUpperCase();
  if (subLegends === "greek") return GREEK_SUB_LEGENDS[letter];
  if (subLegends === "cyrillic") return CYRILLIC_SUB_LEGENDS[letter];
  return undefined;
}

const atlasCache = new Map<string, LegendAtlas>();

function legendKey(label: string, shiftLabel?: string): string {
  return `${label}\u0000${shiftLabel ?? ""}`;
}

const FONT_STACK = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

function setFont(ctx: CanvasRenderingContext2D, weight: number, px: number) {
  ctx.font = `${weight} ${px}px ${FONT_STACK}`;
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  label: string,
  shiftLabel: string | undefined,
  col: number,
  row: number,
  legend: string,
  legendSoft: string,
  style: LegendStyle,
  subLegend: string | undefined,
): void {
  const x = col * CELL;
  const y = row * CELL;
  ctx.clearRect(x, y, CELL, CELL);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (!label && !shiftLabel) {
    // Spacebar: a short engraved bar instead of a word.
    ctx.strokeStyle = legendSoft;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + CELL * 0.3, y + CELL / 2);
    ctx.lineTo(x + CELL * 0.7, y + CELL / 2);
    ctx.stroke();
    return;
  }

  if (style === "corner" && label) {
    if (label.length === 1) {
      // Big alpha/symbol set into the upper-left corner like a custom set.
      setFont(ctx, 700, 50);
      ctx.textAlign = "left";
      ctx.fillStyle = legend;
      ctx.fillText(label, x + CELL * 0.17, y + CELL * 0.36);
      ctx.textAlign = "center";
    } else {
      // Long modifier words stay small and tucked to the bottom-left.
      let fontSize = 26;
      setFont(ctx, 700, fontSize);
      while (fontSize > 12 && ctx.measureText(label).width > CELL * 0.66) {
        fontSize -= 1;
        setFont(ctx, 700, fontSize);
      }
      ctx.fillStyle = legend;
      ctx.textAlign = "left";
      ctx.fillText(label, x + CELL * 0.14, y + CELL * 0.7);
      ctx.textAlign = "center";
    }
  } else if (label) {
    // Single characters get a confident, heavy legend; long modifier labels
    // shrink to fit their keycap just like dye-sub caps do.
    const baseSize = label.length === 1 ? 44 : 30;
    let fontSize = baseSize;
    setFont(ctx, 700, fontSize);
    while (fontSize > 14 && ctx.measureText(label).width > CELL * 0.8) {
      fontSize -= 2;
      setFont(ctx, 700, fontSize);
    }
    ctx.fillStyle = legend;
    ctx.textAlign = "center";
    ctx.fillText(
      label,
      x + CELL / 2,
      y + CELL * (shiftLabel || subLegend ? 0.56 : 0.54),
    );
  }

  if (shiftLabel) {
    setFont(ctx, 600, 26);
    ctx.fillStyle = legendSoft;
    ctx.textAlign = "right";
    ctx.fillText(shiftLabel, x + CELL * 0.86, y + CELL * 0.24);
    ctx.textAlign = "center";
  }

  if (subLegend) {
    setFont(ctx, 600, style === "corner" ? 24 : 22);
    ctx.fillStyle = legendSoft;
    ctx.textAlign = "right";
    ctx.fillText(subLegend, x + CELL * 0.86, y + CELL * 0.78);
    ctx.textAlign = "center";
  }
}

/**
 * Paints every legend for a layout into one canvas texture. All keycaps share
 * this single texture, and each key gets a tiny UV-mapped plane.
 */
export function getLegendAtlas(
  cacheKey: string,
  layout: KeyboardLayout,
  legend: string,
  legendSoft: string,
  options: LegendAtlasOptions = {},
): LegendAtlas {
  const cached = atlasCache.get(cacheKey);
  if (cached) return cached;

  const style = options.style ?? "centered";
  const subLegends = options.subLegends ?? "none";

  const entries: Array<{
    key: string;
    label: string;
    shiftLabel?: string;
    subLegend?: string;
  }> = [];
  const seen = new Set<string>();
  const ensure = (label: string, shiftLabel?: string) => {
    const key = legendKey(label, shiftLabel);
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({
      key,
      label,
      shiftLabel,
      subLegend: subLegendFor(label, subLegends),
    });
  };

  for (const k of layout.keys) ensure(k.label, k.shiftLabel);
  ensure("", undefined); // spacebar bar
  // Keep the atlas bounded; a layout never gets near this in practice.
  entries.splice(MAX_CELLS);

  const canvas = document.createElement("canvas");
  canvas.width = COLS * CELL;
  canvas.height = ROWS * CELL;
  const ctx = canvas.getContext("2d");
  const rects = new Map<string, LegendRect>();

  if (ctx) {
    entries.forEach((entry, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      drawCell(
        ctx,
        entry.label,
        entry.shiftLabel,
        col,
        row,
        legend,
        legendSoft,
        style,
        entry.subLegend,
      );
      rects.set(entry.key, {
        u0: col / COLS,
        v0: 1 - (row + 1) / ROWS,
        u1: (col + 1) / COLS,
        v1: 1 - row / ROWS,
      });
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const atlas: LegendAtlas = { texture, rects };
  atlasCache.set(cacheKey, atlas);
  return atlas;
}

/** Drops cached atlases; used by tests and when a Builder board resets. */
export function clearLegendAtlasCache(): void {
  for (const atlas of atlasCache.values()) atlas.texture.dispose();
  atlasCache.clear();
}

export function rectForKey(
  atlas: LegendAtlas,
  key: KeyboardKey,
): LegendRect {
  return (
    atlas.rects.get(legendKey(key.label, key.shiftLabel)) ??
    atlas.rects.get(legendKey("", undefined)) ?? {
      u0: 0,
      v0: 0,
      u1: 1,
      v1: 1,
    }
  );
}

/** Builds a small plane whose UVs point at one legend cell in the atlas. */
export function createLegendGeometry(
  rect: LegendRect,
  size = 0.8,
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(size, size);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(
      i,
      rect.u0 + u * (rect.u1 - rect.u0),
      rect.v0 + v * (rect.v1 - rect.v0),
    );
  }
  uv.needsUpdate = true;
  return geometry;
}
