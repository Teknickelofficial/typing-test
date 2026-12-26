import type { KeyboardLayoutKind } from "./models";

export type KeySoundKind = "normal" | "spacebar" | "modifier" | "enter" | "backspace";

export type KeyboardKey = {
  /** Unique key code, e.g. KeyA, Digit1, Space, ArrowUp. */
  code: string;
  /** Short legend shown on the keycap and in the live display. */
  label: string;
  /** Shifted symbol, for keys that carry a second legend. */
  shiftLabel?: string;
  /** Character inserted by clicking this key without Shift. */
  char?: string;
  /** Character inserted by clicking when the target expects the shifted symbol. */
  shiftChar?: string;
  /** Centre position in key units, measured from the top-left of the board. */
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  sound: KeySoundKind;
};

export type KeyboardLayout = {
  kind: KeyboardLayoutKind;
  keys: KeyboardKey[];
  /** Total footprint in key units. */
  width: number;
  height: number;
};

const CHAR_LABELS: Record<string, string> = {
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
};

const SHIFT_LABELS: Record<string, string> = {
  Backquote: "~",
  Digit1: "!",
  Digit2: "@",
  Digit3: "#",
  Digit4: "$",
  Digit5: "%",
  Digit6: "^",
  Digit7: "&",
  Digit8: "*",
  Digit9: "(",
  Digit0: ")",
  Minus: "_",
  Equal: "+",
  BracketLeft: "{",
  BracketRight: "}",
  Backslash: "|",
  Semicolon: ":",
  Quote: '"',
  Comma: "<",
  Period: ">",
  Slash: "?",
  NumpadDivide: "/",
  NumpadMultiply: "*",
  NumpadSubtract: "-",
  NumpadAdd: "+",
  NumpadDecimal: ".",
};

const DIGIT_ROW_CODES = [
  "Backquote",
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
  "Digit7",
  "Digit8",
  "Digit9",
  "Digit0",
  "Minus",
  "Equal",
];

const SYMBOL_ONLY = new Set([
  "Backquote",
  "Minus",
  "Equal",
  "BracketLeft",
  "BracketRight",
  "Backslash",
  "Semicolon",
  "Quote",
  "Comma",
  "Period",
  "Slash",
]);

const MODIFIER_CODES = new Set([
  "Escape",
  "Tab",
  "CapsLock",
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "ContextMenu",
  "Enter",
  "NumpadEnter",
  "Backspace",
  "Delete",
  "Insert",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "PrintScreen",
  "ScrollLock",
  "Pause",
  "NumLock",
  "Fn",
]);

function makeKey(
  code: string,
  label: string,
  x: number,
  y: number,
  w: number,
  row: number,
  extra: Partial<KeyboardKey> = {},
): KeyboardKey {
  const modifier = MODIFIER_CODES.has(code) || code.startsWith("F") && /^F\d+$/.test(code);
  const isSpace = code === "Space";
  const isEnter = code === "Enter" || code === "NumpadEnter";
  const isBackspace = code === "Backspace";
  const numeric = /^Digit(\d)$/.exec(code);
  const np = /^Numpad(\d)$/.exec(code);
  const alpha = /^Key([A-Z])$/.exec(code);
  const shiftLabel = extra.shiftLabel ?? SHIFT_LABELS[code];
  const char =
    extra.char ??
    (alpha
      ? alpha[1].toLowerCase()
      : numeric
        ? numeric[1]
        : np
          ? np[1]
          : isSpace
            ? " "
            : CHAR_LABELS[code]);
  // Letters carry an uppercase shift character even though their keycap shows
  // only the single uppercase legend.
  const shiftChar = extra.shiftChar ?? (alpha ? alpha[1] : shiftLabel);

  return {
    code,
    label,
    shiftLabel,
    char,
    shiftChar: char && shiftChar && shiftChar.length === 1 ? shiftChar : undefined,
    x: x + w / 2,
    y: y + 0.5,
    w,
    h: 1,
    row,
    sound: isSpace
      ? "spacebar"
      : isEnter
        ? "enter"
        : isBackspace
          ? "backspace"
          : modifier
            ? "modifier"
            : "normal",
    ...extra,
  };
}

function letterLabel(code: string): string {
  return code.replace("Key", "");
}

function makeRow(
  codes: Array<string | { code: string; label?: string; w?: number; gapBefore?: number }>,
  y: number,
  row: number,
  startX = 0,
): KeyboardKey[] {
  const keys: KeyboardKey[] = [];
  let x = startX;
  for (const entry of codes) {
    const spec = typeof entry === "string" ? { code: entry } : entry;
    x += spec.gapBefore ?? 0;
    const w = spec.w ?? 1;
    let label = spec.label;
    if (!label) {
      if (/^Key[A-Z]$/.test(spec.code)) label = letterLabel(spec.code);
      else if (/^Digit\d$/.test(spec.code)) label = spec.code.slice(5);
      else if (/^Numpad\d$/.test(spec.code)) label = spec.code.slice(6);
      else if (/^F\d+$/.test(spec.code)) label = spec.code;
      else label = codeLabel(spec.code);
    }
    keys.push(makeKey(spec.code, label, x, y, w, row));
    x += w;
  }
  return keys;
}

function codeLabel(code: string): string {
  const labels: Record<string, string> = {
    Escape: "Esc",
    Tab: "Tab",
    CapsLock: "Caps",
    ShiftLeft: "Shift",
    ShiftRight: "Shift",
    ControlLeft: "Ctrl",
    ControlRight: "Ctrl",
    AltLeft: "Alt",
    AltRight: "Alt",
    MetaLeft: "Win",
    MetaRight: "Win",
    ContextMenu: "Menu",
    Fn: "Fn",
    Enter: "Enter",
    NumpadEnter: "Enter",
    Backspace: "Bksp",
    Delete: "Del",
    Insert: "Ins",
    Home: "Home",
    End: "End",
    PageUp: "PgUp",
    PageDown: "PgDn",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    PrintScreen: "PrtSc",
    ScrollLock: "ScrLk",
    Pause: "Pause",
    NumLock: "Num",
    NumpadDivide: "/",
    NumpadMultiply: "*",
    NumpadSubtract: "-",
    NumpadAdd: "+",
    NumpadDecimal: ".",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Space: "",
  };
  return labels[code] ?? code;
}

function mainRows(width: 15 | 16, compact: boolean, startY = 0): KeyboardKey[] {
  const keys: KeyboardKey[] = [];
  if (compact) {
    // 75%: 16u wide. Function row with four groups and two utility keys.
    const fnRow: Array<string | { code: string; gapBefore?: number; w?: number }> = [
      "Escape",
      { code: "F1", gapBefore: 0.25 },
      "F2",
      "F3",
      "F4",
      { code: "F5", gapBefore: 0.25 },
      "F6",
      "F7",
      "F8",
      { code: "F9", gapBefore: 0.25 },
      "F10",
      "F11",
      "F12",
      { code: "PrintScreen", gapBefore: 0.25 },
      "Delete",
    ];
    keys.push(...makeRow(fnRow, startY, 0));
    keys.push(
      ...makeRow(
        [
          ...DIGIT_ROW_CODES,
          { code: "Backspace", label: "Bksp", w: 2 },
          "Home",
        ],
        startY + 1,
        1,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "Tab", w: 1.5 },
          ..."QWERTYUIOP".split("").map((c) => `Key${c}`),
          "BracketLeft",
          "BracketRight",
          { code: "Backslash", w: 1.5 },
          "PageUp",
        ],
        startY + 2,
        2,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "CapsLock", w: 1.75 },
          ..."ASDFGHJKL".split("").map((c) => `Key${c}`),
          "Semicolon",
          "Quote",
          { code: "Enter", w: 2.25 },
          "PageDown",
        ],
        startY + 3,
        3,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "ShiftLeft", label: "Shift", w: 2.25 },
          ..."ZXCVBNM".split("").map((c) => `Key${c}`),
          "Comma",
          "Period",
          "Slash",
          { code: "ShiftRight", label: "Shift", w: 1.75 },
          "End",
          "ArrowUp",
        ],
        startY + 4,
        4,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "ControlLeft", label: "Ctrl", w: 1.25 },
          { code: "MetaLeft", label: "Win", w: 1.25 },
          { code: "AltLeft", label: "Alt", w: 1.25 },
          { code: "Space", w: 5.5 },
          { code: "AltRight", label: "Alt", w: 1.25 },
          { code: "Fn", w: 1.25 },
          { code: "ControlRight", label: "Ctrl", w: 1.25 },
          "ArrowLeft",
          "ArrowDown",
          "ArrowRight",
        ],
        startY + 5,
        5,
      ),
    );
  } else {
    const fnRow: Array<string | { code: string; gapBefore?: number }> = [
      "Escape",
      { code: "F1", gapBefore: 0.5 },
      "F2",
      "F3",
      "F4",
      { code: "F5", gapBefore: 0.5 },
      "F6",
      "F7",
      "F8",
      { code: "F9", gapBefore: 0.5 },
      "F10",
      "F11",
      "F12",
    ];
    keys.push(...makeRow(fnRow, startY, 0));
    keys.push(
      ...makeRow([...DIGIT_ROW_CODES, { code: "Backspace", label: "Bksp", w: 2 }], startY + 1, 1),
    );
    keys.push(
      ...makeRow(
        [
          { code: "Tab", w: 1.5 },
          ..."QWERTYUIOP".split("").map((c) => `Key${c}`),
          "BracketLeft",
          "BracketRight",
          { code: "Backslash", w: 1.5 },
        ],
        startY + 2,
        2,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "CapsLock", w: 1.75 },
          ..."ASDFGHJKL".split("").map((c) => `Key${c}`),
          "Semicolon",
          "Quote",
          { code: "Enter", w: 2.25 },
        ],
        startY + 3,
        3,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "ShiftLeft", label: "Shift", w: 2.25 },
          ..."ZXCVBNM".split("").map((c) => `Key${c}`),
          "Comma",
          "Period",
          "Slash",
          { code: "ShiftRight", label: "Shift", w: 2.75 },
        ],
        startY + 4,
        4,
      ),
    );
    keys.push(
      ...makeRow(
        [
          { code: "ControlLeft", label: "Ctrl", w: 1.25 },
          { code: "MetaLeft", label: "Win", w: 1.25 },
          { code: "AltLeft", label: "Alt", w: 1.25 },
          { code: "Space", w: 6.25 },
          { code: "AltRight", label: "Alt", w: 1.25 },
          { code: "Fn", w: 1.25 },
          { code: "ContextMenu", label: "Menu", w: 1.25 },
          { code: "ControlRight", label: "Ctrl", w: 1.25 },
        ],
        startY + 5,
        5,
      ),
    );
  }
  // Keep the width argument meaningful for future layouts; all rows above fill it.
  void width;
  return keys;
}

function navCluster(startX: number, rows: number): KeyboardKey[] {
  const keys: KeyboardKey[] = [];
  keys.push(...makeRow(["PrintScreen", "ScrollLock", "Pause"], 0, 0, startX));
  keys.push(...makeRow(["Insert", "Home", "PageUp"], 1, 1, startX));
  keys.push(...makeRow(["Delete", "End", "PageDown"], 2, 2, startX));
  keys.push(makeKey("ArrowUp", "↑", startX + 1, 4, 1, 4));
  keys.push(...makeRow(["ArrowLeft", "ArrowDown", "ArrowRight"], 5, 5, startX));
  return keys.filter((key) => key.row < rows);
}

function numpadCluster(startX: number): KeyboardKey[] {
  const keys: KeyboardKey[] = [];
  keys.push(...makeRow(["NumLock", "NumpadDivide", "NumpadMultiply", "NumpadSubtract"], 1, 1, startX));
  keys.push(...makeRow(["Numpad7", "Numpad8", "Numpad9"], 2, 2, startX));
  const add = makeKey("NumpadAdd", "+", startX + 3, 2, 1, 2);
  add.y = 3;
  add.h = 2;
  keys.push(add);
  keys.push(...makeRow(["Numpad4", "Numpad5", "Numpad6"], 3, 3, startX));
  keys.push(...makeRow(["Numpad1", "Numpad2", "Numpad3"], 4, 4, startX));
  const enter = makeKey("NumpadEnter", "Enter", startX + 3, 4, 1, 4);
  enter.y = 5;
  enter.h = 2;
  keys.push(enter);
  const zero = makeKey("Numpad0", "0", startX, 5, 2, 5);
  zero.x = startX + 1;
  keys.push(zero);
  keys.push(makeKey("NumpadDecimal", ".", startX + 2, 5, 1, 5));
  return keys;
}

const layoutCache = new Map<KeyboardLayoutKind, KeyboardLayout>();

export function buildKeyboardLayout(kind: KeyboardLayoutKind): KeyboardLayout {
  const cached = layoutCache.get(kind);
  if (cached) return cached;

  let keys: KeyboardKey[] = [];
  let width = 15;
  if (kind === "75") {
    keys = mainRows(16, true);
    width = 16;
  } else if (kind === "tkl") {
    keys = [...mainRows(15, false), ...navCluster(15.5, 6)];
    width = 18.5;
  } else {
    keys = [...mainRows(15, false), ...navCluster(15.5, 6), ...numpadCluster(19)];
    width = 23;
  }

  const layout: KeyboardLayout = { kind, keys, width, height: 6 };
  layoutCache.set(kind, layout);
  return layout;
}

/** Keys that carry a shifted symbol, for matching a typed character. */
export function findKeyForCharacter(
  layout: KeyboardLayout,
  char: string,
  preferShifted = false,
): KeyboardKey | null {
  if (preferShifted) {
    const shifted = layout.keys.find((key) => key.shiftChar === char);
    if (shifted) return shifted;
  }
  const direct = layout.keys.find((key) => key.char === char && !key.shiftChar);
  if (direct) return direct;
  const normal = layout.keys.find((key) => key.char === char);
  if (normal) return normal;
  return layout.keys.find((key) => key.shiftChar === char) ?? null;
}

/** Maps a physical KeyboardEvent.code to a layout key. */
export function findKeyByCode(layout: KeyboardLayout, code: string): KeyboardKey | null {
  return layout.keys.find((key) => key.code === code) ?? null;
}

const DISPLAY_NAMES: Record<string, string> = {
  Space: "Space",
  Backspace: "Backspace",
  Enter: "Enter",
  NumpadEnter: "Enter",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  MetaLeft: "Win",
  MetaRight: "Win",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

export function keyDisplayName(code: string, fallback = ""): string {
  if (DISPLAY_NAMES[code]) return DISPLAY_NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F\d+$/.test(code)) return code;
  if (/^Numpad/.test(code)) return code.replace("Numpad", "Num ");
  return fallback || code;
}

export function isTypingKey(key: KeyboardKey): boolean {
  return typeof key.char === "string" && key.char.length === 1;
}

export const TYPING_SYMBOL_CODES = SYMBOL_ONLY;
