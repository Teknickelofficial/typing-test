"use client";

import { Check, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  KEYBOARD_MODEL_LIST,
  getKeyboardModel,
  type KeyboardModel,
  type KeyboardModelId,
} from "@/lib/keyboard/models";
import {
  SOUND_PACK_LIST,
  getSoundPack,
  type SoundPack,
  type SoundPackId,
} from "@/lib/keyboard/sound-packs";
import { cn } from "@/lib/utils";

const LAYOUT_LABELS = {
  "75": "75%",
  tkl: "TKL",
  full: "Full-size",
} as const;

/** A tiny isometric-ish board swatch, used to preview a keyboard model. */
export function ModelSwatch({
  model,
  className,
}: {
  model: KeyboardModel;
  className?: string;
}) {
  const { palette } = model;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-11 w-14 shrink-0 flex-col justify-center gap-[3px] overflow-hidden rounded-[8px] border border-black/15 p-1.5",
        "shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_4px_rgba(43,33,25,0.22)]",
        className,
      )}
      style={{
        background: `linear-gradient(155deg, ${palette.caseEdge}66 0%, transparent 38%), ${palette.case}`,
      }}
    >
      <span className="flex gap-[2px]">
        <span
          className="h-[7px] w-4 rounded-[2px]"
          style={{ backgroundColor: palette.keyMod }}
        />
        <span
          className="h-[7px] flex-1 rounded-[2px]"
          style={{ backgroundColor: palette.accent }}
        />
      </span>
      <span className="flex gap-[2px]">
        <span
          className="h-[7px] flex-1 rounded-[2px]"
          style={{ backgroundColor: palette.keyBase }}
        />
        <span
          className="h-[7px] w-3 rounded-[2px]"
          style={{ backgroundColor: palette.keyMod }}
        />
      </span>
      <span className="flex items-center gap-[2px]">
        <span
          className="h-[7px] flex-1 rounded-[2px]"
          style={{ backgroundColor: palette.keyBase }}
        />
        {model.knobs > 0 && (
          <span
            className="size-[7px] rounded-full"
            style={{ backgroundColor: palette.knobRing }}
          />
        )}
      </span>
    </span>
  );
}

/** A compact sound-wave swatch for a sound pack. */
export function SoundSwatch({
  pack,
  active = false,
  className,
}: {
  pack: SoundPack;
  active?: boolean;
  className?: string;
}) {
  const [paper, mid, ink] = pack.swatches;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-11 w-11 shrink-0 items-end justify-center gap-[3px] overflow-hidden rounded-full border border-black/10 pb-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_2px_4px_rgba(43,33,25,0.16)]",
        className,
      )}
      style={{
        background: `radial-gradient(circle at 32% 28%, ${paper} 0%, ${mid} 78%, ${ink} 140%)`,
      }}
    >
      {[10, 18, 13, 22, 9].map((height, index) => (
        <span
          key={index}
          className={cn(
            "w-[3px] rounded-full transition-transform duration-300",
            active && "type-sound-bar",
          )}
          style={{
            height: `${height}px`,
            backgroundColor: ink,
            opacity: 0.78,
            animationDelay: `${index * 90}ms`,
          }}
        />
      ))}
    </span>
  );
}

type SoundPanelProps = {
  modelId: KeyboardModelId;
  soundPack: SoundPackId;
  volume: number;
  muted: boolean;
  onModelChange: (modelId: KeyboardModelId) => void;
  onSoundPackChange: (soundPack: SoundPackId) => void;
  onVolumeChange: (volume: number) => void;
  onVolumeCommit: (volume: number) => void;
  onToggleMuted: () => void;
  onPreview: () => void;
  idPrefix: string;
};

export function SoundPanel({
  modelId,
  soundPack,
  volume,
  muted,
  onModelChange,
  onSoundPackChange,
  onVolumeChange,
  onVolumeCommit,
  onToggleMuted,
  onPreview,
  idPrefix,
}: SoundPanelProps) {
  const activeModel = getKeyboardModel(modelId);
  const activePack = getSoundPack(soundPack);

  return (
    <div className="rail-scroll flex max-h-[min(68vh,38rem)] flex-col gap-5 overflow-y-auto pr-1">
      <div>
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <p className="eyebrow" id={`${idPrefix}-model-label`}>
            Keyboard model
          </p>
          <span className="font-mono text-[0.62rem] uppercase tracking-[0.1em] text-ink-soft">
            {KEYBOARD_MODEL_LIST.length} boards
          </span>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={`${idPrefix}-model-label`}
          data-testid="model-group"
          className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2"
        >
          {KEYBOARD_MODEL_LIST.map((entry, index) => {
            const active = entry.id === modelId;
            const showGroupLabel =
              index === 0 || KEYBOARD_MODEL_LIST[index - 1].group !== entry.group;
            const groupName =
              entry.group === "signature"
                ? "Studio signature"
                : entry.group === "classic"
                  ? "Typewright classics"
                  : "RTINGS-inspired picks";
            return (
              <div key={entry.id} className="contents">
                {showGroupLabel && (
                  <p className="col-span-full mt-1 px-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-ink-soft first:mt-0">
                    {groupName}
                  </p>
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`model-${entry.id}`}
                  onClick={() => onModelChange(entry.id)}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    active
                      ? "border-oxblood/55 bg-oxblood/[0.055] shadow-[inset_0_0_0_1px_rgba(124,45,42,0.16)]"
                      : "border-line bg-paper/70 hover:border-line-strong hover:bg-ink/[0.03]",
                  )}
                >
                  <ModelSwatch model={entry} className="h-10 w-12" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-1 text-[0.8rem] font-semibold leading-tight text-ink">
                      <span className="line-clamp-2">{entry.name}</span>
                      {active && (
                        <Check
                          className="mt-0.5 size-3.5 shrink-0 text-oxblood"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="mt-1 block text-[0.68rem] leading-snug text-ink-muted">
                      {LAYOUT_LABELS[entry.layout]}
                      {entry.knobs > 0
                        ? ` · ${entry.knobs} knob${entry.knobs > 1 ? "s" : ""}`
                        : ""}
                      {entry.lowProfile ? " · low profile" : ""}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2.5 rounded-xl border border-line/70 bg-desk/40 px-3 py-2 text-xs leading-relaxed text-ink-muted">
          <span className="font-medium text-ink">{activeModel.name}.</span>{" "}
          {activeModel.blurb}
        </p>
      </div>

      <div className="border-t border-line/80 pt-4">
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <p className="eyebrow" id={`${idPrefix}-sound-label`}>
            Sound pack
          </p>
          <span className="font-mono text-[0.62rem] uppercase tracking-[0.1em] text-ink-soft">
            {SOUND_PACK_LIST.length} packs
          </span>
        </div>
        <div
          role="radiogroup"
          aria-labelledby={`${idPrefix}-sound-label`}
          data-testid="sound-group"
          className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2"
        >
          {SOUND_PACK_LIST.map((entry, index) => {
            const active = entry.id === soundPack;
            const showGroupLabel =
              index === 0 || SOUND_PACK_LIST[index - 1].group !== entry.group;
            const groupName =
              entry.group === "imported"
                ? "Imported switch recordings"
                : "Typewright classics";
            return (
              <div key={entry.id} className="contents">
                {showGroupLabel && (
                  <p className="col-span-full mt-1 px-0.5 text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-ink-soft first:mt-0">
                    {groupName}
                  </p>
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`sound-${entry.id}`}
                  onClick={() => onSoundPackChange(entry.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    active
                      ? "border-oxblood/55 bg-oxblood/[0.055] shadow-[inset_0_0_0_1px_rgba(124,45,42,0.16)]"
                      : "border-line bg-paper/70 hover:border-line-strong hover:bg-ink/[0.03]",
                  )}
                >
                  <SoundSwatch pack={entry} active={active} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[0.8rem] font-semibold leading-tight text-ink">
                      <span className="truncate">{entry.name}</span>
                      {active && (
                        <Check
                          className="size-3.5 shrink-0 text-oxblood"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="mt-1 block text-[0.68rem] leading-snug text-ink-muted">
                      {entry.tagline}
                    </span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <div className="mt-2.5 flex items-start justify-between gap-3 rounded-xl border border-line/70 bg-desk/40 px-3 py-2">
          <p className="text-xs leading-relaxed text-ink-muted">
            <span className="font-medium text-ink">{activePack.name}.</span>{" "}
            {activePack.blurb}{" "}
            <span className="text-ink-soft">{activePack.credit}.</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onPreview}
            data-testid="preview-sound"
            className="h-8 shrink-0 rounded-full border-line-strong bg-paper px-3 text-ink hover:bg-ink/[0.045]"
          >
            <Play className="size-3.5" aria-hidden="true" />
            Hear it
          </Button>
        </div>
      </div>

      <div className="border-t border-line/80 pt-4">
        <div className="mb-2.5 flex items-center justify-between">
          <p className="eyebrow" id={`${idPrefix}-volume-label`}>
            Volume
          </p>
          <span className="font-mono text-xs tabular-nums text-ink-muted">
            {Math.round(volume * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-pressed={muted}
            aria-label={muted ? "Unmute typing sounds" : "Mute typing sounds"}
            data-testid="mute-toggle"
            onClick={onToggleMuted}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              muted
                ? "border-oxblood/40 bg-oxblood/10 text-oxblood"
                : "border-line bg-paper text-ink hover:bg-ink/[0.045]",
            )}
          >
            {muted ? (
              <VolumeX className="size-4" aria-hidden="true" />
            ) : (
              <Volume2 className="size-4" aria-hidden="true" />
            )}
          </button>
          <Slider
            aria-label="Typing sound volume"
            value={[Math.round(volume * 100)]}
            min={0}
            max={100}
            step={1}
            onValueChange={(value) => {
              const next = typeof value === "number" ? value : value[0];
              if (typeof next === "number") onVolumeChange(next / 100);
            }}
            onValueCommitted={(value) => {
              const next = Array.isArray(value) ? value[0] : value;
              if (typeof next === "number") onVolumeCommit(next / 100);
            }}
            className="flex-1"
          />
        </div>
        <p className="mt-2.5 text-[0.7rem] leading-relaxed text-ink-soft">
          {muted
            ? "Sounds are muted. The keyboard still moves as you type."
            : "Keyboard model and sound pack are chosen separately and remembered on this device."}
        </p>
      </div>
    </div>
  );
}
