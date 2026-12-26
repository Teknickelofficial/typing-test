import { describe, expect, it } from "vitest";
import {
  COLORWAYS,
  DEFAULT_KEYBOARD_BUILD,
  KEYBOARD_BUILD_STORAGE_KEY,
  applyColorway,
  buildFromPreset,
  buildSpecLines,
  createDefaultBuild,
  decodeBuildToken,
  encodeBuildToken,
  matchColorway,
  paintKey,
  parseKeyboardBuild,
  randomizeBuild,
  resolveBuildModel,
  sanitizeKeyboardBuild,
} from "@/lib/keyboard/build";
import { KEYBOARD_MODEL_LIST, KEYBOARD_MODELS } from "@/lib/keyboard/models";
import {
  DEFAULT_SWITCH_ID,
  SWITCHES_COVER_ALL_PACKS,
  SWITCH_LIST,
  SWITCH_SOUND_MAP,
  getSwitch,
  isSwitchId,
  soundPackForSwitch,
  switchSoundName,
} from "@/lib/keyboard/switches";
import { SOUND_PACK_LIST } from "@/lib/keyboard/sound-packs";
import { buildKeyboardLayout } from "@/lib/keyboard/layouts";
import {
  hash2,
  mulberry32,
  tileFbm,
  tileFbmAniso,
  tileValueNoise,
} from "@/components/ui/keyboard3d/textures";
import {
  CYRILLIC_SUB_LEGENDS,
  GREEK_SUB_LEGENDS,
  clearLegendAtlasCache,
  subLegendFor,
} from "@/components/ui/keyboard3d/legend-atlas";

describe("switches and the local sound mapping", () => {
  it("defines seven switches with unique ids and valid sound packs", () => {
    expect(SWITCH_LIST).toHaveLength(7);
    expect(new Set(SWITCH_LIST.map((s) => s.id)).size).toBe(7);
    for (const entry of SWITCH_LIST) {
      expect(isSwitchId(entry.id)).toBe(true);
      expect(SOUND_PACK_LIST.some((pack) => pack.id === entry.soundPack)).toBe(true);
      expect(SWITCH_SOUND_MAP[entry.id]).toBe(entry.soundPack);
      expect(entry.blurb.length).toBeGreaterThan(10);
      expect(entry.forceGrams).toBeGreaterThan(0);
    }
  });

  it("maps each switch one-to-one onto the existing local sound packs", () => {
    const packs = new Set(SWITCH_LIST.map((s) => s.soundPack));
    expect(packs.size).toBe(7);
    expect(SWITCHES_COVER_ALL_PACKS).toBe(true);
    expect(soundPackForSwitch("cream-linear")).toBe("nk-cream");
    expect(soundPackForSwitch("chalk-scissor")).toBe("chalk");
    expect(switchSoundName("walnut-thock")).toBe("Walnut thock");
  });

  it("falls back to the default switch for unknown ids", () => {
    expect(DEFAULT_SWITCH_ID).toBe("cream-linear");
    expect(isSwitchId("nope")).toBe(false);
    expect(getSwitch("nope").id).toBe(DEFAULT_SWITCH_ID);
    expect(soundPackForSwitch(undefined)).toBe("nk-cream");
  });
});

describe("keyboard build state", () => {
  it("opens on a TKL board", () => {
    const build = createDefaultBuild();
    expect(build.layout).toBe("tkl");
    expect(keyboardStorageKey()).toBe("typewright:keyboard-build:v1");
    expect(KEYBOARD_BUILD_STORAGE_KEY).toBe("typewright:keyboard-build:v1");
    expect(DEFAULT_KEYBOARD_BUILD.layout).toBe("tkl");
    // Frozen shared default: updates must return new objects.
    expect(Object.isFrozen(DEFAULT_KEYBOARD_BUILD)).toBe(true);
  });

  function keyboardStorageKey() {
    return KEYBOARD_BUILD_STORAGE_KEY;
  }

  it("sanitizes garbage back to a complete, valid build", () => {
    expect(sanitizeKeyboardBuild(null)).toEqual(createDefaultBuild());
    const dirty = sanitizeKeyboardBuild({
      layout: "nope",
      basePreset: "not-a-board",
      caseShape: 7,
      caseFinish: "glitter",
      caseColor: "not-a-color",
      switchId: "unobtainium",
      cutaway: "yes",
      keycaps: {
        profile: "bubble",
        legendStyle: "nope",
        subLegends: "klingon",
        alpha: "#GGGGGG",
        painted: {
          KeyQ: "#ff0000",
          "bad code!": "#00ff00",
          KeyW: "red",
          KeyE: 12,
        },
      },
    });
    expect(dirty.layout).toBe("tkl");
    expect(dirty.basePreset).toBe(createDefaultBuild().basePreset);
    expect(dirty.switchId).toBe(DEFAULT_SWITCH_ID);
    expect(dirty.keycaps.painted).toEqual({ KeyQ: "#ff0000" });
    expect(dirty.keycaps.alpha).toMatch(/^#[0-9a-f]{6}$/);
    expect(parseKeyboardBuild("nope")).toBeNull();
  });

  it("builds a valid preset from each of the ten models", () => {
    expect(KEYBOARD_MODEL_LIST).toHaveLength(10);
    for (const model of KEYBOARD_MODEL_LIST) {
      const build = buildFromPreset(model.id);
      expect(build.basePreset).toBe(model.id);
      expect(build.layout).toBe(model.layout);
      expect(KEYBOARD_MODELS).toContain(model.id);
      expect(sanitizeKeyboardBuild(build)).toEqual(build);
      expect(resolveBuildModel(build).customBuild).toBe(true);
    }
  });

  it("paints and erases single keys immutably", () => {
    const base = createDefaultBuild();
    const painted = paintKey(base, "KeyQ", "#ff8800");
    expect(painted.keycaps.painted).toEqual({ KeyQ: "#ff8800" });
    expect(base.keycaps.painted).toEqual({});
    expect(paintKey(painted, "KeyQ", "#ff8800")).toBe(painted);
    expect(paintKey(painted, "bad code", "#ff0000")).toBe(painted);
    expect(paintKey(painted, "KeyQ", "not-a-color")).toBe(painted);
    const erased = paintKey(painted, "KeyQ", null);
    expect(erased.keycaps.painted).toEqual({});
    expect(paintKey(erased, "KeyQ", null)).toBe(erased);
  });

  it("applies colourways, clears paints and detects the match", () => {
    let build = paintKey(createDefaultBuild(), "KeyQ", "#ff8800");
    const curated = COLORWAYS[0];
    const colorway = applyColorway(build, curated);
    expect(colorway.keycaps.painted).toEqual({});
    expect(colorway.caseColor).toBe(curated.caseColor);
    build = colorway;
    expect(matchColorway(build)?.id).toBe(curated.id);
    expect(matchColorway(paintKey(build, "KeyQ", "#ff0000"))).toBeNull();
  });

  it("randomizes deterministically with an injected RNG", () => {
    const a = randomizeBuild(createDefaultBuild(), mulberry32(1));
    const b = randomizeBuild(createDefaultBuild(), mulberry32(1));
    expect(a).toEqual(b);
    expect(a.layout).toBe("tkl");
    expect(a.keycaps.painted).toEqual({});
    expect(isSwitchId(a.switchId)).toBe(true);
  });

  it("round-trips a build through a URL-safe token", () => {
    const build = paintKey(buildFromPreset("dual-knob"), "Escape", "#00aaff");
    const token = encodeBuildToken(build);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeBuildToken(token)).toEqual(build);
    expect(decodeBuildToken("not!!valid")).toBeNull();
    expect(decodeBuildToken("e30")).toEqual(createDefaultBuild());
  });

  it("resolves the build into a renderable model", () => {
    const base = createDefaultBuild();
    const build = {
      ...base,
      cutaway: true,
      switchId: "chalk-scissor" as const,
      keycaps: {
        ...base.keycaps,
        profile: "sa" as const,
        legendStyle: "corner" as const,
        subLegends: "cyrillic" as const,
      },
    };
    const paintedBuild = paintKey(build, "KeyQ", "#ff8800");
    const model = resolveBuildModel(paintedBuild);
    expect(model.id).toBe(build.basePreset);
    expect(model.layout).toBe("tkl");
    expect(model.caseShape).toBe(build.caseShape);
    expect(model.caseFinish).toBe(build.caseFinish);
    expect(model.caseMaterial).toBe(build.caseMaterial);
    expect(model.keycapProfile).toBe("sa");
    expect(model.lowProfile).toBe(false);
    expect(model.roundCaps).toBe(false);
    expect(model.legendStyle).toBe("corner");
    expect(model.subLegends).toBe("cyrillic");
    expect(model.cutaway).toBe(true);
    expect(model.switchId).toBe("chalk-scissor");
    expect(model.paintedKeys).toEqual({ KeyQ: "#ff8800" });
    expect(model.customBuild).toBe(true);
    expect(model.accentKeys.length).toBeGreaterThan(0);

    const low = resolveBuildModel({
      ...createDefaultBuild(),
      keycaps: { ...createDefaultBuild().keycaps, profile: "low" },
    });
    expect(low.lowProfile).toBe(true);

    // Painted maps are copied so later edits cannot mutate the resolved model.
    expect(model.paintedKeys).not.toBe(paintedBuild.keycaps.painted);
  });

  it("summarizes the build in human-readable spec lines", () => {
    const lines = buildSpecLines(buildFromPreset("typewriter"));
    expect(lines.length).toBeGreaterThanOrEqual(5);
    expect(lines[0]).toContain("layout");
    expect(lines.join("\n")).toContain("Typewriter Heavy");
    const layout = buildKeyboardLayout("tkl");
    expect(layout.keys.length).toBeGreaterThan(60);
  });
});

describe("procedural texture noise", () => {
  it("is deterministic for a given seed and differs across seeds", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect([c(), c(), c()]).not.toEqual(seqA);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(hash2(3, 7, 1)).toBe(hash2(3, 7, 1));
    expect(hash2(3, 7, 1)).not.toBe(hash2(3, 9, 1));
  });

  it("tiles seamlessly across its period", () => {
    for (const [x, y] of [
      [0, 0],
      [0.37, 0.81],
      [1.4, 2.6],
      [-0.2, 0.5],
    ]) {
      expect(tileValueNoise(x + 4, y, 4, 4, 9)).toBeCloseTo(
        tileValueNoise(x, y, 4, 4, 9),
        10,
      );
      expect(tileValueNoise(x, y + 6, 5, 6, 9)).toBeCloseTo(
        tileValueNoise(x, y, 5, 6, 9),
        10,
      );
    }
  });

  it("stays in [0, 1] and tiles for fbm helpers", () => {
    for (let i = 0; i < 40; i++) {
      const u = i / 40;
      const v = (i * 7) % 40 / 40;
      const f = tileFbm(u, v, 8, 11);
      const g = tileFbmAniso(u, v, 16, 2, 5);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      expect(tileFbm(u + 1, v, 8, 11)).toBeCloseTo(f, 9);
      expect(tileFbm(u, v + 1, 8, 11)).toBeCloseTo(f, 9);
      expect(tileFbmAniso(u + 1, v + 1, 16, 2, 5)).toBeCloseTo(g, 9);
    }
    expect(tileFbm(0.3, 0.7, 8, 11)).not.toBe(tileFbm(0.3, 0.7, 8, 12));
  });
});

describe("legend atlas sub-legends", () => {
  function clearCache() {
    clearLegendAtlasCache();
  }

  it("maps Greek sub-legends to unique letters for A–X only", () => {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWX".split("");
    expect(Object.keys(GREEK_SUB_LEGENDS).sort()).toEqual([...letters].sort());
    const values = letters.map((l) => GREEK_SUB_LEGENDS[l]);
    expect(new Set(values).size).toBe(24);
    for (const letter of letters) {
      expect(subLegendFor(letter, "greek")).toBe(GREEK_SUB_LEGENDS[letter]);
      expect(subLegendFor(letter.toLowerCase(), "greek")).toBe(
        GREEK_SUB_LEGENDS[letter],
      );
    }
    expect(subLegendFor("Y", "greek")).toBeUndefined();
    expect(subLegendFor("Z", "greek")).toBeUndefined();
  });

  it("maps Cyrillic sub-legends for every letter A–Z", () => {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    expect(Object.keys(CYRILLIC_SUB_LEGENDS).sort()).toEqual([...letters].sort());
    expect(new Set(letters.map((l) => CYRILLIC_SUB_LEGENDS[l])).size).toBe(26);
    expect(CYRILLIC_SUB_LEGENDS.H).toBe("Х");
    expect(CYRILLIC_SUB_LEGENDS.X).toBe("Ж");
    expect(subLegendFor("Z", "cyrillic")).toBe("З");
  });

  it("only labels single alpha characters and honours 'none'", () => {
    for (const label of ["Shift", "F1", "", " ", "Enter"]) {
      expect(subLegendFor(label, "greek")).toBeUndefined();
      expect(subLegendFor(label, "cyrillic")).toBeUndefined();
    }
    expect(subLegendFor("A", "none")).toBeUndefined();
    expect(subLegendFor("A", undefined)).toBeUndefined();
    clearCache();
  });
});
