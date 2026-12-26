import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  durationLabel,
  isTestDuration,
  sanitizePreferences,
  TEST_DURATIONS,
} from "@/hooks/use-keyboard-preferences";
import {
  buildKeyboardLayout,
  findKeyByCode,
  findKeyForCharacter,
  isTypingKey,
  keyDisplayName,
} from "@/lib/keyboard/layouts";
import {
  getKeyboardModel,
  isKeyboardModelId,
  KEYBOARD_MODEL_LIST,
  KEYBOARD_MODELS,
} from "@/lib/keyboard/models";
import {
  DEFAULT_SOUND_PACK,
  getSoundPack,
  isSoundPackId,
  SOUND_PACK_LIST,
  SOUND_PACKS,
} from "@/lib/keyboard/sound-packs";

describe("keyboard layouts", () => {
  const kinds = ["75", "tkl", "full"] as const;

  it("builds every layout with unique key codes that stay inside its footprint", () => {
    for (const kind of kinds) {
      const layout = buildKeyboardLayout(kind);
      expect(layout.kind).toBe(kind);
      expect(layout.keys.length).toBeGreaterThan(70);
      const codes = new Set(layout.keys.map((key) => key.code));
      expect(codes.size).toBe(layout.keys.length);
      for (const key of layout.keys) {
        expect(key.x - key.w / 2).toBeGreaterThanOrEqual(-1e-9);
        expect(key.x + key.w / 2).toBeLessThanOrEqual(layout.width + 1e-9);
        expect(key.y - key.h / 2).toBeGreaterThanOrEqual(-1e-9);
        expect(key.y + key.h / 2).toBeLessThanOrEqual(layout.height + 1e-9);
        expect(key.w).toBeGreaterThan(0);
        expect(key.h).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the 75% compact, TKL mid-sized and full-size widest", () => {
    const compact = buildKeyboardLayout("75");
    const tkl = buildKeyboardLayout("tkl");
    const full = buildKeyboardLayout("full");
    expect(compact.keys.length).toBe(83);
    expect(tkl.keys.length).toBeGreaterThan(compact.keys.length);
    expect(full.keys.length).toBeGreaterThan(tkl.keys.length);
    expect(compact.width).toBeLessThan(tkl.width);
    expect(tkl.width).toBeLessThan(full.width);
    expect(full.width).toBe(23);
    expect(full.height).toBe(6);
  });

  it("returns the same cached layout object per kind", () => {
    expect(buildKeyboardLayout("75")).toBe(buildKeyboardLayout("75"));
  });

  it("types letters, digits, punctuation and space from keycaps", () => {
    const layout = buildKeyboardLayout("75");
    const a = findKeyByCode(layout, "KeyA");
    expect(a).not.toBeNull();
    expect(a && isTypingKey(a)).toBe(true);
    expect(a?.char).toBe("a");
    expect(a?.shiftChar).toBe("A");

    const space = findKeyByCode(layout, "Space");
    expect(space && isTypingKey(space)).toBe(true);
    expect(space?.char).toBe(" ");

    const enter = findKeyByCode(layout, "Enter");
    expect(enter && isTypingKey(enter)).toBe(false);
    expect(findKeyByCode(layout, "Digit1")?.shiftChar).toBe("!");
    expect(findKeyByCode(layout, "NumpadEnter")).toBeNull(); // 75% has no numpad
  });

  it("maps shifted and unshifted characters back to their keys", () => {
    const full = buildKeyboardLayout("full");
    expect(findKeyForCharacter(full, "q")?.code).toBe("KeyQ");
    expect(findKeyForCharacter(full, "Q")?.code).toBe("KeyQ");
    expect(findKeyForCharacter(full, "!")?.code).toBe("Digit1");
    expect(findKeyForCharacter(full, "?")?.code).toBe("Slash");
    expect(findKeyForCharacter(full, " ")?.code).toBe("Space");
    expect(findKeyForCharacter(full, "1", true)?.code).toBe("Numpad1");
    expect(findKeyForCharacter(full, "\u2603")).toBeNull();
  });

  it("names keys for the live display", () => {
    expect(keyDisplayName("KeyZ")).toBe("Z");
    expect(keyDisplayName("Digit7")).toBe("7");
    expect(keyDisplayName("Space")).toBe("Space");
    expect(keyDisplayName("ShiftLeft")).toBe("Shift");
    expect(keyDisplayName("Backspace")).toBe("Backspace");
    expect(keyDisplayName("F5")).toBe("F5");
    expect(keyDisplayName("Unknown", "?")).toBe("?");
  });
});

describe("keyboard model catalog", () => {
  it("has ten distinct boards with valid ids and palettes", () => {
    expect(KEYBOARD_MODELS.length).toBe(10);
    expect(new Set(KEYBOARD_MODELS).size).toBe(10);
    expect(KEYBOARD_MODEL_LIST.map((model) => model.id)).toEqual([
      ...KEYBOARD_MODELS,
    ]);
    for (const model of KEYBOARD_MODEL_LIST) {
      expect(isKeyboardModelId(model.id)).toBe(true);
      expect(["75", "tkl", "full"]).toContain(model.layout);
      expect([0, 1, 2]).toContain(model.knobs);
      expect(model.swatches).toHaveLength(3);
      expect(model.name.length).toBeGreaterThan(2);
      expect(model.blurb.length).toBeGreaterThan(10);
      expect(model.palette.case).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("covers the signature dual-knob board, classics and RTINGS picks", () => {
    const ids = KEYBOARD_MODEL_LIST.map((model) => model.id);
    expect(ids).toEqual(
      expect.arrayContaining([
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
      ]),
    );
    const dualKnob = getKeyboardModel("dual-knob");
    expect(dualKnob.knobs).toBe(2);
    expect(dualKnob.hasDisplay).toBe(true);
    expect(getKeyboardModel("wooting-80he").layout).toBe("tkl");
    expect(getKeyboardModel("keychron-q6-ultra").layout).toBe("full");
    expect(getKeyboardModel("k70-core").wristRest).toBe(true);
    expect(getKeyboardModel("mx-keys-s").lowProfile).toBe(true);
  });

  it("falls back safely for unknown ids", () => {
    expect(isKeyboardModelId("nope")).toBe(false);
    expect(isKeyboardModelId(42)).toBe(false);
    // @ts-expect-error deliberately invalid for the fallback check
    expect(getKeyboardModel("nope").id).toBe("dual-knob");
  });
});

describe("sound pack catalog", () => {
  it("offers seven distinct packs including the three imported recordings", () => {
    expect(SOUND_PACKS.length).toBe(7);
    expect(new Set(SOUND_PACKS).size).toBe(7);
    expect(SOUND_PACK_LIST.map((pack) => pack.id)).toEqual([...SOUND_PACKS]);
    for (const pack of SOUND_PACK_LIST) {
      expect(isSoundPackId(pack.id)).toBe(true);
      expect(pack.swatches).toHaveLength(3);
      expect(pack.credit.length).toBeGreaterThan(3);
    }
    for (const id of ["nk-cream", "kailh-box-white", "glorious-panda"]) {
      expect(isSoundPackId(id)).toBe(true);
    }
    expect(DEFAULT_SOUND_PACK).toBe("nk-cream");
    expect(getSoundPack("glorious-panda").credit).toContain("Aksh Aggarwal");
    expect(getSoundPack("kailh-box-white").credit).toContain("edy");
    expect(getSoundPack("nk-cream").credit).toContain("Jinwooisme");
  });

  it("falls back safely for unknown ids", () => {
    expect(isSoundPackId("nope")).toBe(false);
    // @ts-expect-error deliberately invalid for the fallback check
    expect(getSoundPack("nope").id).toBe("nk-cream");
  });
});

describe("preferences", () => {
  it("mixes valid stored values with defaults", () => {
    const prefs = sanitizePreferences({
      keyboardModel: "typewriter",
      soundPack: "glorious-panda",
      volume: 2,
      muted: true,
      durationSec: "free",
    });
    expect(prefs).toEqual({
      keyboardModel: "typewriter",
      soundPack: "glorious-panda",
      volume: 1,
      muted: true,
      durationSec: "free",
      customBuild: null,
    });
  });

  it("keeps keyboard model and sound pack decoupled", () => {
    const prefs = sanitizePreferences({
      keyboardModel: "walnut",
      soundPack: "kailh-box-white",
      durationSec: 15,
    });
    expect(prefs.keyboardModel).toBe("walnut");
    expect(prefs.soundPack).toBe("kailh-box-white");
    expect(prefs.durationSec).toBe(15);
  });

  it("migrates the legacy single preset into matching model and pack", () => {
    expect(sanitizePreferences({ preset: "walnut", volume: 0.4 })).toEqual({
      ...DEFAULT_PREFERENCES,
      keyboardModel: "walnut",
      soundPack: "walnut",
      volume: 0.4,
    });
    expect(sanitizePreferences({ preset: "typewriter" }).keyboardModel).toBe(
      "typewriter",
    );
    expect(sanitizePreferences({ preset: "typewriter" }).soundPack).toBe(
      "typewriter",
    );
  });

  it("lets explicit new fields win over a leftover legacy preset", () => {
    const prefs = sanitizePreferences({
      preset: "walnut",
      keyboardModel: "chalk",
      soundPack: "nk-cream",
    });
    expect(prefs.keyboardModel).toBe("chalk");
    expect(prefs.soundPack).toBe("nk-cream");
  });

  it("falls back to defaults for garbage, out-of-range or unknown values", () => {
    expect(sanitizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(sanitizePreferences("walnut")).toEqual(DEFAULT_PREFERENCES);
    expect(
      sanitizePreferences({
        keyboardModel: "unknown",
        soundPack: "unknown",
        volume: Number.NaN,
        muted: "yes",
        durationSec: 99,
      }),
    ).toEqual(DEFAULT_PREFERENCES);
    expect(sanitizePreferences({ preset: "unknown", volume: -3 })).toEqual({
      ...DEFAULT_PREFERENCES,
      volume: 0,
    });
  });

  it("recognises supported durations and labels them", () => {
    expect(TEST_DURATIONS).toEqual([15, 30, 60, "free"]);
    expect(isTestDuration("free")).toBe(true);
    expect(isTestDuration(15)).toBe(true);
    expect(isTestDuration(45)).toBe(false);
    expect(isTestDuration("30")).toBe(false);
    expect(durationLabel("free")).toBe("Free");
    expect(durationLabel(60)).toBe("60s");
  });
});
