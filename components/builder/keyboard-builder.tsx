"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  Copy,
  Dices,
  Download,
  Eraser,
  Keyboard,
  Paintbrush,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { MechanicalKeyboard } from "@/components/ui/mechanical-keyboard";
import { ModelSwatch } from "@/components/typing/sound-controls";
import { SiteTabs } from "@/components/ui/site-tabs";
import { useKeyboardBuild } from "@/hooks/use-keyboard-build";
import { usePreferences } from "@/hooks/use-keyboard-preferences";
import { previewKeyboardSound } from "@/lib/keyboard/audio-engine";
import { BASE_PATH, withBasePath } from "@/lib/site-path";
import {
  CASE_FINISHES,
  CASE_FINISH_LABELS,
  CASE_MATERIAL_LABELS,
  CASE_SHAPES,
  CASE_SHAPE_LABELS,
  COLORWAYS,
  COLOR_SWATCHES,
  KEYCAP_FINISH_IDS,
  KEYCAP_FINISH_LABELS,
  KEYCAP_PROFILE_DEFS,
  LAYOUT_BLURBS,
  LAYOUT_LABELS,
  LEGEND_STYLE_IDS,
  LEGEND_STYLE_LABELS,
  PLATE_MATERIAL_IDS,
  PLATE_MATERIALS,
  SUB_LEGEND_IDS,
  SUB_LEGEND_LABELS,
  applyColorway,
  buildDisplayName,
  buildFromPreset,
  buildSpecLines,
  decodeBuildToken,
  encodeBuildToken,
  matchColorway,
  paintKey,
  randomizeBuild,
  resolveBuildModel,
  type BuildRole,
  type KeyboardBuild,
} from "@/lib/keyboard/build";
import { buildKeyboardLayout, type KeyboardLayout } from "@/lib/keyboard/layouts";
import {
  KEYBOARD_MODEL_LIST,
  type CaseFinish,
  type CaseMaterial,
  type CaseShape,
  type KeycapFinish,
  type KeycapProfile,
  type KeyboardModelId,
  type LegendStyle,
  type PlateMaterial,
  type SubLegendStyle,
} from "@/lib/keyboard/models";
import { getSoundPack } from "@/lib/keyboard/sound-packs";
import {
  SWITCH_LIST,
  getSwitch,
  soundPackForSwitch,
  type SwitchDef,
} from "@/lib/keyboard/switches";
import { cn } from "@/lib/utils";

/* ----------------------------- small helpers ----------------------------- */

function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace("#", "");
  if (raw.length === 3) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16),
    ];
  }
  return [
    parseInt(raw.slice(0, 2), 16) || 0,
    parseInt(raw.slice(2, 4), 16) || 0,
    parseInt(raw.slice(4, 6), 16) || 0,
  ];
}

/** Readable ink for text drawn on a keycap of the given colour. */
function contrastInk(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.56 ? "#2a2018" : "#f8f2e8";
}

function sameBuild(a: KeyboardBuild, b: KeyboardBuild): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "keyboard"
  );
}

/* --------------------------- reusable controls ---------------------------- */

type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  idPrefix,
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
  idPrefix: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-xl border border-line/70 bg-desk/45 p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-testid={`${idPrefix}-${option.value}`}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-w-fit flex-1 rounded-lg px-2.5 py-1.5 text-[0.76rem] font-medium leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              active
                ? "bg-ink text-[#f7f0e4] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(43,33,25,0.25)]"
                : "text-ink-muted hover:bg-paper/70 hover:text-ink",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
  aside,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          {label}
        </label>
        {aside}
      </div>
      {children}
    </div>
  );
}

/** Colour swatches + native picker. Used for case and the four keycap roles. */
function ColorField({
  label,
  value,
  onChange,
  testId,
  compact = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  testId: string;
  compact?: boolean;
}) {
  const inputId = `${testId}-input`;
  return (
    <div
      className={cn(
        "rounded-xl border border-line/70 bg-desk/35 p-2.5",
        compact && "p-2",
      )}
      data-testid={`${testId}-field`}
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="text-[0.64rem] font-semibold uppercase tracking-[0.13em] text-ink-soft"
        >
          {label}
        </label>
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-[0.64rem] uppercase tracking-[0.04em] text-ink-muted">
            {value}
          </span>
          <input
            id={inputId}
            type="color"
            value={value}
            data-testid={`${testId}-picker`}
            onChange={(event) => onChange(event.target.value)}
            aria-label={`${label} custom colour`}
            className="size-7 cursor-pointer rounded-full border border-line-strong bg-transparent p-0.5 shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          />
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {COLOR_SWATCHES.map((swatch, index) => {
          const active = swatch.toLowerCase() === value.toLowerCase();
          return (
            <button
              key={swatch}
              type="button"
              aria-label={`${label}: ${swatch}`}
              aria-pressed={active}
              title={swatch}
              data-testid={`${testId}-swatch-${index}`}
              onClick={() => onChange(swatch)}
              className={cn(
                "size-5 rounded-full border border-black/20 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/70",
                active &&
                  "ring-2 ring-oxblood ring-offset-2 ring-offset-paper",
              )}
              style={{ backgroundColor: swatch }}
            />
          );
        })}
      </div>
    </div>
  );
}

function Panel({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-2xl border border-line/70 bg-paper/85 p-4 shadow-[0_16px_38px_-30px_rgba(63,43,24,0.55)] backdrop-blur-sm sm:p-5",
        className,
      )}
    >
      <h2 className="font-serif text-[1.2rem] font-medium leading-tight text-ink">
        {title}
      </h2>
      {hint && (
        <p className="mt-1 text-[0.74rem] leading-relaxed text-ink-muted">{hint}</p>
      )}
      <div className="mt-3.5 space-y-3.5">{children}</div>
    </section>
  );
}

/* ------------------------------- key map ---------------------------------- */

function KeyMap({
  layout,
  colors,
  painted,
  eraser,
  onPaint,
}: {
  layout: KeyboardLayout;
  /** Base (unpainted) colour for every key code. */
  colors: Record<string, string>;
  painted: Record<string, string>;
  eraser: boolean;
  onPaint: (code: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Key paint map — click keys to paint"
      data-testid="builder-paint-map"
      className="relative w-full select-none overflow-hidden rounded-[0.9rem] border border-white/10 bg-[#160f0a] p-1.5 shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]"
      style={{ aspectRatio: `${layout.width} / ${layout.height}` }}
    >
      {layout.keys.map((k) => {
        const isPainted = Object.prototype.hasOwnProperty.call(painted, k.code);
        const color = painted[k.code] ?? colors[k.code] ?? "#3a3a3a";
        const label =
          k.label.length <= 1
            ? k.label.toUpperCase()
            : k.w >= 1.5
              ? k.label.slice(0, 3)
              : "";
        return (
          <button
            key={k.code}
            type="button"
            data-testid={`builder-key-${k.code}`}
            data-painted={isPainted ? "true" : "false"}
            aria-label={`${k.label || k.code} key${isPainted ? " (painted)" : ""}`}
            aria-pressed={isPainted}
            title={k.label || k.code}
            onPointerDown={(event) => {
              event.preventDefault();
              onPaint(k.code);
            }}
            onClick={(event) => event.preventDefault()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onPaint(k.code);
              }
            }}
            className={cn(
              "absolute flex items-center justify-center overflow-hidden rounded-[3px] border text-[0.5rem] font-bold leading-none shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_1px_rgba(0,0,0,0.45)] outline-none transition-[filter,box-shadow] [transform:scale(0.88)] hover:z-10 hover:brightness-110 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-[#ffcf9e]",
              eraser ? "cursor-cell" : "cursor-crosshair",
              isPainted && "ring-1 ring-white/70",
            )}
            style={{
              left: `${((k.x - k.w / 2) / layout.width) * 100}%`,
              top: `${((k.y - 0.5) / layout.height) * 100}%`,
              width: `${(k.w / layout.width) * 100}%`,
              height: `${(1 / layout.height) * 100}%`,
              backgroundColor: color,
              color: contrastInk(color),
            }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------ main builder ------------------------------ */

export function KeyboardBuilder() {
  const router = useRouter();
  const { build, setBuild, updateBuild, resetBuild } = useKeyboardBuild();
  const { preferences, activateBuild } = usePreferences();
  const [paintMode, setPaintMode] = useState<"brush" | "eraser">("brush");
  const [paintColor, setPaintColor] = useState("#f26a2e");
  const [copied, setCopied] = useState(false);
  const sharedLinkRef = useRef<HTMLInputElement>(null);

  const layout = useMemo(() => buildKeyboardLayout(build.layout), [build.layout]);
  const resolvedModel = useMemo(() => resolveBuildModel(build), [build]);
  const colorway = useMemo(() => matchColorway(build), [build]);
  const title = buildDisplayName(build);
  const switchDef = getSwitch(build.switchId);
  const switchSoundPack = getSoundPack(soundPackForSwitch(build.switchId));
  const practiceSoundPack = getSoundPack(preferences.soundPack);
  const paintedCount = Object.keys(build.keycaps.painted).length;
  const specLines = useMemo(() => buildSpecLines(build), [build]);

  /* --------------------- shareable URL (?b=token) ------------------------ */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("b");
    if (!token) return;
    const decoded = decodeBuildToken(token);
    if (decoded) {
      setBuild(decoded);
      toast.success("Loaded the shared keyboard build");
    } else {
      toast.error("That share link is not a valid keyboard build");
    }
    // Only on first mount: later edits should not be overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------- handlers ------------------------------ */

  const loadPreset = useCallback(
    (id: KeyboardModelId) => {
      setBuild(buildFromPreset(id));
    },
    [setBuild],
  );

  const handleColorway = useCallback(
    (index: number) => {
      const next = COLORWAYS[index];
      if (next) updateBuild((current) => applyColorway(current, next));
    },
    [updateBuild],
  );

  const handleSwitchPreview = useCallback(
    (switchId: SwitchDef["id"]) => {
      previewKeyboardSound(soundPackForSwitch(switchId), preferences.volume);
    },
    [preferences.volume],
  );

  const handlePaintKey = useCallback(
    (code: string) => {
      updateBuild((current) =>
        paintKey(current, code, paintMode === "eraser" ? null : paintColor),
      );
    },
    [updateBuild, paintMode, paintColor],
  );

  const clearPaints = useCallback(() => {
    updateBuild((current) =>
      Object.keys(current.keycaps.painted).length === 0
        ? current
        : { ...current, keycaps: { ...current.keycaps, painted: {} } },
    );
  }, [updateBuild]);

  const handleRandomize = useCallback(() => {
    updateBuild((current) => randomizeBuild(current));
  }, [updateBuild]);

  const handleReset = useCallback(() => {
    resetBuild();
    setPaintMode("brush");
    setPaintColor("#f26a2e");
  }, [resetBuild]);

  const applyInPractice = useCallback(
    (withSwitchSound: boolean) => {
      activateBuild(
        build,
        withSwitchSound ? { soundPack: soundPackForSwitch(build.switchId) } : undefined,
      );
      router.push("/");
    },
    [activateBuild, build, router],
  );

  const copyShareLink = useCallback(async () => {
    const token = encodeBuildToken(build);
    // Prefixed exports (GitHub Pages) use trailing slashes; keep the shared
    // URL canonical so opening it never needs a redirect.
    const builderPath = `${withBasePath("/builder")}${BASE_PATH ? "/" : ""}`;
    const url = `${window.location.origin}${builderPath}?b=${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
      toast.success("Share link copied");
    } catch {
      // Clipboard blocked: show the link so it can be copied by hand.
      if (sharedLinkRef.current) {
        sharedLinkRef.current.hidden = false;
        sharedLinkRef.current.value = url;
        sharedLinkRef.current.focus();
        sharedLinkRef.current.select();
      }
      toast.message("Copy this share link", { description: url });
    }
  }, [build]);

  const downloadPng = useCallback(() => {
    const out = document.createElement("canvas");
    out.width = 1600;
    out.height = 1000;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    // Warm studio backdrop echoing the stage.
    const backdrop = ctx.createRadialGradient(800, 260, 40, 800, 360, 980);
    backdrop.addColorStop(0, "#51392a");
    backdrop.addColorStop(0.48, "#2b1d14");
    backdrop.addColorStop(1, "#130c08");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, out.width, out.height);

    // Title block.
    ctx.fillStyle = "#f7efe1";
    ctx.font = '600 58px Georgia, "Times New Roman", serif';
    ctx.fillText(title, 72, 104);
    ctx.fillStyle = "rgba(247, 239, 225, 0.68)";
    ctx.font = '500 22px "Segoe UI", Arial, sans-serif';
    ctx.fillText("Typewright · Keyboard Builder", 74, 144);

    // Snapshot of the live 3D stage if it has painted.
    const stage = document.querySelector(
      '[data-testid="builder-preview-pad"] [data-testid="keyboard-stage"]',
    );
    const glCanvas = stage?.querySelector("canvas") as HTMLCanvasElement | null;
    if (glCanvas && glCanvas.width > 0 && glCanvas.height > 0) {
      const maxW = 1440;
      const maxH = 560;
      const scale = Math.min(maxW / glCanvas.width, maxH / glCanvas.height);
      const dw = glCanvas.width * scale;
      const dh = glCanvas.height * scale;
      try {
        ctx.drawImage(glCanvas, (out.width - dw) / 2, 198 + (maxH - dh) / 2, dw, dh);
      } catch {
        // Tainted or lost context: fall through to the spec sheet only.
      }
    }

    // Swatch row + spec lines.
    const swatches = [build.caseColor, build.keycaps.alpha, build.keycaps.modifier, build.keycaps.accent];
    swatches.forEach((color, index) => {
      ctx.beginPath();
      ctx.arc(86 + index * 44, 806, 13, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.stroke();
    });

    ctx.font = '500 23px "Segoe UI", Arial, sans-serif';
    const lines = specLines.slice(0, 6);
    lines.forEach((line, index) => {
      const column = index < 3 ? 0 : 1;
      const row = index % 3;
      const x = 72 + column * 760;
      ctx.fillStyle = "rgba(247, 239, 225, 0.86)";
      ctx.fillText(line, x, 866 + row * 36, 700);
    });

    out.toBlob((blob) => {
      if (!blob) {
        toast.error("Could not render the PNG");
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `typewright-${slugify(title)}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast.success("PNG downloaded");
    }, "image/png");
  }, [build, specLines, title]);

  /* ------------------------------ derived -------------------------------- */

  const roleColors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const k of layout.keys) {
      const modifierLike = k.sound !== "normal" && k.sound !== "spacebar";
      map[k.code] = resolvedModel.accentKeys.includes(k.code)
        ? build.keycaps.accent
        : modifierLike
          ? build.keycaps.modifier
          : build.keycaps.alpha;
    }
    return map;
  }, [layout, resolvedModel.accentKeys, build.keycaps.alpha, build.keycaps.modifier, build.keycaps.accent]);

  const paintRoles: Array<{ role: BuildRole; label: string; color: string }> = [
    { role: "accent", label: "Accent", color: build.keycaps.accent },
    { role: "alpha", label: "Alpha", color: build.keycaps.alpha },
    { role: "modifier", label: "Modifier", color: build.keycaps.modifier },
  ];

  const presetBuilds = useMemo(
    () =>
      KEYBOARD_MODEL_LIST.map((model) => ({
        model,
        preset: buildFromPreset(model.id),
      })),
    [],
  );
  const activePreset = presetBuilds.find(({ preset }) => sameBuild(preset, build));

  /* -------------------------------- render ------------------------------- */

  return (
    <div className="flex min-h-svh flex-col">
      <header className="glass-chrome sticky top-0 z-30 border-b border-line/60">
        <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-[0.6rem] bg-oxblood font-serif text-xl font-semibold leading-none text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(43,33,25,0.28)]"
            >
              T
            </span>
            <div className="leading-none">
              <p className="font-serif text-[1.35rem] font-semibold tracking-[-0.01em] text-ink">
                Typewright
              </p>
              <p className="mt-1 hidden text-[0.66rem] font-medium uppercase tracking-[0.17em] text-ink-muted sm:block">
                Build it. Type it.
              </p>
            </div>
          </Link>

          <SiteTabs className="ml-1 sm:ml-4" />

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-line/70 bg-paper/60 px-3 py-1.5 text-[0.7rem] font-medium text-ink-muted md:inline-flex">
              <Volume2 className="size-3.5" aria-hidden="true" />
              Practice sound: {practiceSoundPack.name}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow flex items-center gap-1.5">
              <Paintbrush className="size-3.5" aria-hidden="true" />
              Keyboard Builder
            </p>
            <h1
              data-testid="builder-title"
              className="mt-1.5 font-serif text-[2rem] font-medium leading-[1.08] tracking-[-0.01em] text-ink sm:text-[2.5rem]"
            >
              {title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">
              {colorway
                ? colorway.blurb
                : "A custom mix — tune the case, keycaps, plate, switches and individual keys below."}{" "}
              Changes save automatically in this browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              data-testid="builder-randomize"
              onClick={handleRandomize}
              className="glass-control h-9 gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
            >
              <Dices className="size-3.5" aria-hidden="true" />
              Randomize
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="builder-reset"
              onClick={handleReset}
              className="glass-control h-9 gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="builder-download"
              onClick={downloadPng}
              className="glass-control h-9 gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download PNG
            </Button>
            <Button
              type="button"
              variant="outline"
              data-testid="builder-copy-link"
              onClick={copyShareLink}
              className="glass-control h-9 gap-1.5 rounded-full px-3.5 text-[0.8rem] font-medium text-ink"
            >
              {copied ? (
                <Check className="size-3.5 text-moss" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy link"}
            </Button>
          </div>
        </div>
        <input
          ref={sharedLinkRef}
          readOnly
          hidden
          aria-label="Share link"
          data-testid="builder-share-link"
          className="mb-4 w-full rounded-xl border border-line bg-paper px-3 py-2 font-mono text-[0.7rem] text-ink-muted"
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_27rem]">
          {/* ------------------------- left: preview ------------------------- */}
          <div className="min-w-0 space-y-5">
            <section
              data-testid="builder-preview-pad"
              aria-label="3D keyboard preview"
              className="keyboard-pad glass-pad rounded-[1.6rem] p-2.5 sm:p-3.5"
            >
              <MechanicalKeyboard
                model={resolvedModel}
                soundPack={soundPackForSwitch(build.switchId)}
                volume={preferences.volume}
                muted={preferences.muted}
                idleLabel="Press any key..."
              />
            </section>

            {/* Use in practice / sound independence */}
            <section
              aria-label="Use this keyboard in practice"
              className="rounded-2xl border border-line/70 bg-paper/85 p-4 shadow-[0_16px_38px_-30px_rgba(63,43,24,0.55)] sm:p-5"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Button
                  type="button"
                  data-testid="use-in-practice"
                  onClick={() => applyInPractice(false)}
                  className="h-11 flex-1 gap-2 rounded-full bg-oxblood px-5 text-[0.86rem] font-medium text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_4px_rgba(43,33,25,0.25)] hover:bg-oxblood-deep"
                >
                  <Keyboard className="size-4" aria-hidden="true" />
                  Use in practice
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="use-with-sound"
                  onClick={() => applyInPractice(true)}
                  className="glass-control h-11 flex-1 gap-2 rounded-full px-5 text-[0.82rem] font-medium text-ink"
                >
                  <Volume2 className="size-4" aria-hidden="true" />
                  Use this sound too
                </Button>
              </div>
              <p className="mt-2.5 text-[0.72rem] leading-relaxed text-ink-muted">
                <span className="font-medium text-ink">Use in practice</span> keeps
                your chosen sound pack ({practiceSoundPack.name}) and only swaps the
                board.{" "}
                <span className="font-medium text-ink">Use this sound too</span>{" "}
                additionally switches practice to {switchSoundPack.name} — the local
                pack mapped to {switchDef.name} switches.
              </p>
            </section>

            {/* Per-key painting */}
            <Panel
              title="Paint individual keys"
              hint="Pick a colour, then click or tap keys on the flat map to override their cap colour. Painted keys always win over the role colours."
            >
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label="Paint tool"
                  className="flex gap-1 rounded-xl border border-line/70 bg-desk/45 p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paintMode === "brush"}
                    data-testid="paint-mode-brush"
                    onClick={() => setPaintMode("brush")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                      paintMode === "brush"
                        ? "bg-ink text-[#f7f0e4]"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    <Paintbrush className="size-3.5" aria-hidden="true" />
                    Brush
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={paintMode === "eraser"}
                    data-testid="paint-mode-eraser"
                    onClick={() => setPaintMode("eraser")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                      paintMode === "eraser"
                        ? "bg-ink text-[#f7f0e4]"
                        : "text-ink-muted hover:text-ink",
                    )}
                  >
                    <Eraser className="size-3.5" aria-hidden="true" />
                    Eraser
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {paintRoles.map((entry) => {
                    const active =
                      paintMode === "brush" &&
                      paintColor.toLowerCase() === entry.color.toLowerCase();
                    return (
                      <button
                        key={entry.role}
                        type="button"
                        data-testid={`paint-role-${entry.role}`}
                        aria-pressed={active}
                        onClick={() => {
                          setPaintColor(entry.color);
                          setPaintMode("brush");
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[0.72rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                          active
                            ? "border-oxblood/60 bg-paper text-ink shadow-sm"
                            : "border-line/70 bg-desk/35 text-ink-muted hover:text-ink",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="size-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: entry.color }}
                        />
                        {entry.label}
                      </button>
                    );
                  })}
                  <label className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-desk/35 py-1 pl-2.5 pr-1 text-[0.72rem] font-medium text-ink-muted">
                    Custom
                    <input
                      type="color"
                      value={paintColor}
                      data-testid="paint-color-picker"
                      aria-label="Custom paint colour"
                      onChange={(event) => {
                        setPaintColor(event.target.value);
                        setPaintMode("brush");
                      }}
                      className="size-6 cursor-pointer rounded-full border border-line-strong bg-transparent p-0.5"
                    />
                  </label>
                </div>

                <span className="ml-auto flex items-center gap-2 text-[0.72rem] text-ink-muted">
                  <span data-testid="paint-count">
                    {paintedCount === 0
                      ? "No painted keys"
                      : `${paintedCount} painted key${paintedCount === 1 ? "" : "s"}`}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-testid="paint-clear"
                    onClick={clearPaints}
                    disabled={paintedCount === 0}
                    className="h-7 rounded-full px-2.5 text-[0.72rem] text-ink-muted hover:text-ink"
                  >
                    Clear paints
                  </Button>
                </span>
              </div>

              <div className="mx-auto max-w-[42rem]">
                <KeyMap
                  layout={layout}
                  colors={roleColors}
                  painted={build.keycaps.painted}
                  eraser={paintMode === "eraser"}
                  onPaint={handlePaintKey}
                />
              </div>
              <p className="text-center text-[0.68rem] text-ink-soft">
                {paintMode === "eraser"
                  ? "Eraser: click a painted key to restore its role colour."
                  : "Brush: click any key to paint it with the selected colour."}
              </p>
            </Panel>

            {/* Live spec sheet */}
            <Panel
              title="Spec sheet"
              hint="Everything on this board, summarised live."
            >
              <div data-testid="builder-spec" className="space-y-2">
                <div className="flex items-center gap-2">
                  {[build.caseColor, build.keycaps.alpha, build.keycaps.modifier, build.keycaps.accent, build.keycaps.legend].map(
                    (color, index) => (
                      <span
                        key={`${color}-${index}`}
                        aria-hidden="true"
                        className="size-4 rounded-full border border-black/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
                        style={{ backgroundColor: color }}
                      />
                    ),
                  )}
                  <span className="ml-1 font-mono text-[0.64rem] uppercase tracking-[0.1em] text-ink-soft">
                    {build.basePreset}
                  </span>
                </div>
                <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {specLines.map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2 text-[0.76rem] leading-snug text-ink-muted"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[0.32rem] size-1.5 shrink-0 rounded-full bg-oxblood/60"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>
          </div>

          {/* -------------------------- right: controls ---------------------- */}
          <aside className="min-w-0 space-y-4" aria-label="Keyboard Builder controls">
            <Panel
              title="Preset boards"
              hint="Start from one of the ten studio boards, then make it yours."
            >
              <div className="grid grid-cols-2 gap-1.5">
                {presetBuilds.map(({ model, preset }) => {
                  const active = activePreset?.model.id === model.id;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      data-testid={`preset-${model.id}`}
                      aria-pressed={active}
                      title={`${model.name} — ${model.tagline}`}
                      onClick={() => loadPreset(model.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                        active
                          ? "border-oxblood/55 bg-paper shadow-sm"
                          : "border-line/70 bg-desk/30 hover:border-line-strong hover:bg-paper/70",
                      )}
                    >
                      <ModelSwatch model={model} className="h-8 w-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.72rem] font-semibold leading-tight text-ink">
                          {model.name}
                        </span>
                        <span className="mt-0.5 block font-mono text-[0.56rem] uppercase tracking-[0.08em] text-ink-soft">
                          {LAYOUT_LABELS[preset.layout]}
                        </span>
                      </span>
                      {active && (
                        <Check
                          className="size-3.5 shrink-0 text-oxblood"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Layout" hint={LAYOUT_BLURBS[build.layout]}>
              <Segmented
                label="Layout"
                value={build.layout}
                onChange={(next) =>
                  updateBuild((current) => ({ ...current, layout: next }))
                }
                idPrefix="layout"
                options={[
                  { value: "75", label: "75%" },
                  { value: "tkl", label: "TKL" },
                  { value: "full", label: "Full-size" },
                ]}
              />
              <p className="text-[0.7rem] leading-relaxed text-ink-soft">
                Hardware features (knobs, OLED strip, wrist rest) come from the base
                preset. The default build opens on a TKL board.
              </p>
            </Panel>

            <Panel
              title="Colourways"
              hint="Six original Typewright palettes. Picking one resets per-key paints."
            >
              <div className="grid grid-cols-2 gap-1.5">
                {COLORWAYS.map((entry, index) => {
                  const active = colorway?.id === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      data-testid={`colorway-${entry.id}`}
                      aria-pressed={active}
                      title={entry.blurb}
                      onClick={() => handleColorway(index)}
                      className={cn(
                        "rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                        active
                          ? "border-oxblood/55 bg-paper shadow-sm"
                          : "border-line/70 bg-desk/30 hover:border-line-strong hover:bg-paper/70",
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        {entry.swatches.map((swatch) => (
                          <span
                            key={swatch}
                            aria-hidden="true"
                            className="size-3.5 rounded-full border border-black/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
                            style={{ backgroundColor: swatch }}
                          />
                        ))}
                        {active && (
                          <Check
                            className="ml-auto size-3.5 text-oxblood"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="mt-1.5 block text-[0.76rem] font-semibold leading-tight text-ink">
                        {entry.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Case" hint="Silhouette, surface finish, shell material and colour.">
              <Field label="Shape">
                <Segmented<CaseShape>
                  label="Case shape"
                  value={build.caseShape}
                  onChange={(next) =>
                    updateBuild((current) => ({ ...current, caseShape: next }))
                  }
                  idPrefix="case-shape"
                  options={CASE_SHAPES.map((value) => ({
                    value,
                    label: CASE_SHAPE_LABELS[value],
                  }))}
                />
              </Field>
              <Field label="Finish">
                <Segmented<CaseFinish>
                  label="Case finish"
                  value={build.caseFinish}
                  onChange={(next) =>
                    updateBuild((current) => ({ ...current, caseFinish: next }))
                  }
                  idPrefix="case-finish"
                  options={CASE_FINISHES.map((value) => ({
                    value,
                    label: CASE_FINISH_LABELS[value],
                  }))}
                />
              </Field>
              <Field label="Shell material">
                <Segmented<CaseMaterial>
                  label="Case material"
                  value={build.caseMaterial}
                  onChange={(next) =>
                    updateBuild((current) => ({ ...current, caseMaterial: next }))
                  }
                  idPrefix="case-material"
                  options={[
                    { value: "metal", label: CASE_MATERIAL_LABELS.metal },
                    { value: "wood", label: CASE_MATERIAL_LABELS.wood },
                    { value: "lacquer", label: CASE_MATERIAL_LABELS.lacquer },
                  ]}
                />
              </Field>
              <ColorField
                label="Case colour"
                value={build.caseColor}
                testId="case-color"
                onChange={(next) =>
                  updateBuild((current) => ({ ...current, caseColor: next }))
                }
              />
            </Panel>

            <Panel
              title="Keycaps"
              hint="Sculpted cap family, legends and the four colour roles."
            >
              <Field
                label="Profile"
                aside={
                  <span className="text-[0.68rem] text-ink-muted">
                    {
                      KEYCAP_PROFILE_DEFS.find(
                        (entry) => entry.id === build.keycaps.profile,
                      )?.blurb
                    }
                  </span>
                }
              >
                <Segmented<KeycapProfile>
                  label="Keycap profile"
                  value={build.keycaps.profile}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, profile: next },
                    }))
                  }
                  idPrefix="profile"
                  options={KEYCAP_PROFILE_DEFS.map((entry) => ({
                    value: entry.id,
                    label: entry.label,
                  }))}
                />
              </Field>
              <Field label="Cap surface">
                <Segmented<KeycapFinish>
                  label="Keycap finish"
                  value={build.keycaps.finish}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, finish: next },
                    }))
                  }
                  idPrefix="keycap-finish"
                  options={KEYCAP_FINISH_IDS.map((value) => ({
                    value,
                    label: KEYCAP_FINISH_LABELS[value],
                  }))}
                />
              </Field>
              <Field label="Legend style">
                <Segmented<LegendStyle>
                  label="Legend style"
                  value={build.keycaps.legendStyle}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, legendStyle: next },
                    }))
                  }
                  idPrefix="legend-style"
                  options={LEGEND_STYLE_IDS.map((value) => ({
                    value,
                    label: LEGEND_STYLE_LABELS[value],
                  }))}
                />
              </Field>
              <Field label="Sub-legends" aside={<span className="text-[0.68rem] text-ink-muted">Printed on alpha keys</span>}>
                <Segmented<SubLegendStyle>
                  label="Sub-legends"
                  value={build.keycaps.subLegends}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, subLegends: next },
                    }))
                  }
                  idPrefix="sublegends"
                  options={SUB_LEGEND_IDS.map((value) => ({
                    value,
                    label: SUB_LEGEND_LABELS[value],
                  }))}
                />
              </Field>

              <div className="grid gap-2 sm:grid-cols-2">
                <ColorField
                  label="Alpha keys"
                  testId="role-alpha"
                  compact
                  value={build.keycaps.alpha}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, alpha: next },
                    }))
                  }
                />
                <ColorField
                  label="Modifiers"
                  testId="role-modifier"
                  compact
                  value={build.keycaps.modifier}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, modifier: next },
                    }))
                  }
                />
                <ColorField
                  label="Accent keys"
                  testId="role-accent"
                  compact
                  value={build.keycaps.accent}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, accent: next },
                    }))
                  }
                />
                <ColorField
                  label="Legend ink"
                  testId="role-legend"
                  compact
                  value={build.keycaps.legend}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      keycaps: { ...current.keycaps, legend: next },
                    }))
                  }
                />
              </div>
            </Panel>

            <Panel
              title="Switches"
              hint="Seven switch feels, each voiced by one of the existing local sound packs. Previewing a switch never changes your practice sound."
            >
              <div
                role="radiogroup"
                aria-label="Switch type"
                data-testid="builder-switch-list"
                className="space-y-2"
              >
                {SWITCH_LIST.map((entry) => {
                  const active = build.switchId === entry.id;
                  const pack = getSoundPack(entry.soundPack);
                  return (
                    <div
                      key={entry.id}
                      data-testid={`switch-card-${entry.id}`}
                      data-sound-pack={entry.soundPack}
                      className={cn(
                        "rounded-xl border px-3 py-2.5 transition-colors",
                        active
                          ? "border-oxblood/55 bg-paper shadow-[0_1px_2px_rgba(43,33,25,0.08)]"
                          : "border-line/70 bg-desk/30",
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`${entry.name} — ${entry.kind}, ${entry.forceGrams} gram force, ${entry.travelMm.toFixed(1)} millimetres travel`}
                          data-testid={`switch-${entry.id}`}
                          onClick={() =>
                            updateBuild((current) => ({
                              ...current,
                              switchId: entry.id,
                            }))
                          }
                          className="flex min-w-0 flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                        >
                          <span
                            aria-hidden="true"
                            className="mt-0.5 size-5 shrink-0 rounded-full border border-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1px_2px_rgba(43,33,25,0.25)]"
                            style={{
                              background: `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.75) 0%, ${entry.swatch} 46%, rgba(20,14,10,0.55) 120%)`,
                            }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-[0.82rem] font-semibold leading-tight text-ink">
                                {entry.name}
                              </span>
                              <span className="rounded-full bg-ink/[0.06] px-1.5 py-0.5 font-mono text-[0.56rem] uppercase tracking-[0.08em] text-ink-muted">
                                {entry.kind}
                              </span>
                              {active && (
                                <Check
                                  className="size-3.5 shrink-0 text-oxblood"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <span className="mt-1 block font-mono text-[0.62rem] uppercase tracking-[0.07em] text-ink-soft">
                              {entry.forceGrams} gf actuation · {entry.travelMm.toFixed(1)} mm travel
                            </span>
                            <span className="mt-1 block text-[0.72rem] leading-snug text-ink-muted">
                              {entry.blurb}
                            </span>
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          data-testid={`switch-preview-${entry.id}`}
                          aria-label={`Hear ${entry.name} — plays ${pack.name}`}
                          onClick={() => handleSwitchPreview(entry.id)}
                          className="h-7 shrink-0 gap-1 rounded-full px-2 text-[0.7rem] font-medium text-ink-muted hover:bg-ink/[0.05] hover:text-ink"
                        >
                          <Play className="size-3" aria-hidden="true" />
                          Hear it
                        </Button>
                      </div>
                      <p className="mt-2 flex items-center gap-1.5 border-t border-line/70 pt-1.5 text-[0.66rem] text-ink-soft">
                        <Volume2 className="size-3 shrink-0" aria-hidden="true" />
                        <span>
                          Sound:{" "}
                          <span className="font-medium text-ink-muted">
                            {pack.name}
                          </span>{" "}
                          · {pack.credit}
                        </span>
                      </p>
                    </div>
                  );
                })}
              </div>
            </Panel>

            <Panel
              title="Plate & view"
              hint="The plate under the caps, plus the transparent-cap cutaway."
            >
              <Field label="Plate material">
                <Segmented<PlateMaterial>
                  label="Plate material"
                  value={build.plateMaterial}
                  onChange={(next) =>
                    updateBuild((current) => ({
                      ...current,
                      plateMaterial: next,
                    }))
                  }
                  idPrefix="plate"
                  options={PLATE_MATERIAL_IDS.map((value) => ({
                    value,
                    label: PLATE_MATERIALS[value].label,
                  }))}
                />
              </Field>
              <button
                type="button"
                role="switch"
                aria-checked={build.cutaway}
                data-testid="cutaway-toggle"
                onClick={() =>
                  updateBuild((current) => ({
                    ...current,
                    cutaway: !current.cutaway,
                  }))
                }
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-line/70 bg-desk/30 px-3 py-2.5 text-left transition-colors hover:border-line-strong hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
              >
                <span className="min-w-0">
                  <span className="block text-[0.8rem] font-semibold leading-tight text-ink">
                    Cutaway view
                  </span>
                  <span className="mt-0.5 block text-[0.7rem] leading-snug text-ink-muted">
                    Transparent keycaps reveal switch housings, stems and the plate
                    underneath.
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative h-5 w-9 shrink-0 rounded-full transition-colors",
                    build.cutaway ? "bg-oxblood" : "bg-ink/15",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-4 rounded-full bg-paper shadow-[0_1px_2px_rgba(0,0,0,0.3)] transition-all",
                      build.cutaway ? "left-[1.125rem]" : "left-0.5",
                    )}
                  />
                </span>
              </button>
            </Panel>

            <p className="px-1 text-center text-[0.68rem] leading-relaxed text-ink-soft">
              Saved automatically in this browser only — builds, painted keys and
              switch choices never leave your device.
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
