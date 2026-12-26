"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  RoundedBox,
} from "@react-three/drei";
import * as THREE from "three";
import type { KeyboardKey, KeyboardLayout } from "@/lib/keyboard/layouts";
import { buildKeyboardLayout } from "@/lib/keyboard/layouts";
import type {
  CaseFinish,
  CaseMaterial,
  CaseShape,
  KeyboardModel,
  KeycapFinish,
  KeycapProfile,
  LegendStyle,
  PlateMaterial,
  SubLegendStyle,
} from "@/lib/keyboard/models";
import { getSwitch } from "@/lib/keyboard/switches";
import {
  KEYCAP_PROFILE_SPECS,
  clampRow,
  createCaseShellGeometry,
  createFrameRingGeometry,
  createKeycapGeometry,
  createKnobGeometry,
  createSculptedLegendGeometry,
  keycapHeightFor,
  profileMaxHeight,
} from "./geometry";
import {
  acquireProceduralTextures,
  getProceduralTexture,
  type ProceduralTextureKind,
} from "./textures";
import {
  createLegendGeometry,
  getLegendAtlas,
  rectForKey,
  type LegendAtlas,
} from "./legend-atlas";
import type { KeyboardProjection, OrbitInput } from "./types";

/* -------------------------------------------------------------------------- */
/* Board geometry constants (1 unit = one keycap)                             */
/* -------------------------------------------------------------------------- */

const TOP_BEZEL = 0.95;
const BOTTOM_BEZEL = 0.38;
const SIDE_BEZEL = 0.4;
/** Top of the case frame lip. */
const FRAME_TOP = 0.2;
const FRAME_HEIGHT = 0.07;
const BODY_TOP = FRAME_TOP - FRAME_HEIGHT;
const BODY_BOTTOM = -0.4;
/** Top surface of the recessed switch plate. */
const PLATE_TOP = 0.17;
/** Underside of the keycaps. */
const KEY_BOTTOM = 0.22;
/** Floor under the case feet where contact shadows and reflections land. */
const GROUND_Y = -0.445;
const CAMERA_ELEVATION = Math.atan2(11.5, 13);
const DEG2RAD = Math.PI / 180;
const CAP_GAP = 0.1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* -------------------------------------------------------------------------- */
/* Style resolution for preset and custom boards                              */
/* -------------------------------------------------------------------------- */

type SceneStyle = {
  caseShape: CaseShape;
  caseFinish: CaseFinish;
  caseMaterial: CaseMaterial;
  profile: KeycapProfile;
  keycapFinish: KeycapFinish;
  legendStyle: LegendStyle;
  subLegends: SubLegendStyle;
  plateMaterial: PlateMaterial;
  roundCaps: boolean;
  cutaway: boolean;
  painted: Record<string, string>;
};

const WOOD_PRESETS = new Set(["walnut"]);
const LACQUER_PRESETS = new Set(["typewriter", "chalk"]);
const ANGULAR_PRESETS = new Set(["dual-knob", "wooting-80he", "k70-core"]);
const BRUSHED_PRESETS = new Set(["dual-knob"]);
const GLOSS_PRESETS = new Set(["typewriter"]);

function resolveSceneStyle(model: KeyboardModel): SceneStyle {
  return {
    caseShape:
      model.caseShape ?? (ANGULAR_PRESETS.has(model.id) ? "angular" : "rounded"),
    caseFinish:
      model.caseFinish ??
      (GLOSS_PRESETS.has(model.id)
        ? "gloss"
        : BRUSHED_PRESETS.has(model.id)
          ? "brushed"
          : "matte"),
    caseMaterial:
      model.caseMaterial ??
      (WOOD_PRESETS.has(model.id)
        ? "wood"
        : LACQUER_PRESETS.has(model.id)
          ? "lacquer"
          : "metal"),
    profile:
      model.keycapProfile ??
      (model.lowProfile ? "low" : model.roundCaps ? "sa" : "cherry"),
    keycapFinish: model.keycapFinish ?? "matte",
    legendStyle: model.legendStyle ?? "centered",
    subLegends: model.subLegends ?? "none",
    plateMaterial:
      model.plateMaterial ?? (model.lowProfile ? "alu" : "pcb"),
    // Round vintage caps are a fixed-preset feature; custom builds use sculpted caps.
    roundCaps: !!model.roundCaps && !model.keycapProfile,
    cutaway: !!model.cutaway,
    painted: model.paintedKeys ?? {},
  };
}

function keyHeightFor(model: KeyboardModel, style: SceneStyle, row: number): number {
  if (style.roundCaps) return 0.58;
  return keycapHeightFor(style.profile, clampRow(row));
}

function maxCapHeight(style: SceneStyle): number {
  return style.roundCaps ? 0.58 : profileMaxHeight(style.profile);
}

function capFootprint(key: KeyboardKey): { w: number; d: number } {
  return {
    w: Math.max(0.56, key.w - CAP_GAP),
    d: Math.max(0.56, key.h - CAP_GAP),
  };
}

/* -------------------------------------------------------------------------- */
/* GPU quality tier (DPR cap, shadow resolution, planar reflection gate)      */
/* -------------------------------------------------------------------------- */

export type GpuTier = "low" | "high";

let cachedTier: GpuTier | null = null;

/** Picks a render budget from the GPU string, cores and device memory. */
export function detectGpuTier(): GpuTier {
  if (cachedTier) return cachedTier;
  let tier: GpuTier = "high";
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl")) as WebGLRenderingContext | null;
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "")
        : "";
      if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) {
        tier = "low";
      }
      const cores =
        typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
      const memory =
        typeof navigator !== "undefined"
          ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
          : 8;
      if (cores <= 4 || memory <= 4) tier = "low";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    tier = "low";
  }
  cachedTier = tier;
  return tier;
}

/** Test seam: forget the cached GPU tier. */
export function resetGpuTierCache(): void {
  cachedTier = null;
}

/* -------------------------------------------------------------------------- */
/* Board metrics                                                              */
/* -------------------------------------------------------------------------- */

function boardMetrics(layout: KeyboardLayout) {
  const width = layout.width + SIDE_BEZEL * 2;
  const depth = layout.height + TOP_BEZEL + BOTTOM_BEZEL;
  const centerZ = (BOTTOM_BEZEL - TOP_BEZEL) / 2;
  const knobHeight = 0.46;
  const knobRadius = 0.36;
  const knobZ = -layout.height / 2 - 0.47;
  const knobY = PLATE_TOP + knobHeight / 2 + 0.06;
  return { width, depth, centerZ, knobHeight, knobRadius, knobZ, knobY };
}

function knobsFor(layout: KeyboardLayout, model: KeyboardModel) {
  const m = boardMetrics(layout);
  const knobs: Array<{ x: number; y: number; z: number }> = [];
  if (model.knobs === 2) {
    knobs.push(
      { x: -(layout.width / 2 - 0.22), y: m.knobY, z: m.knobZ },
      { x: layout.width / 2 - 0.22, y: m.knobY, z: m.knobZ },
    );
  } else if (model.knobs === 1) {
    knobs.push({ x: layout.width / 2 - 0.22, y: m.knobY, z: m.knobZ });
  }
  return knobs;
}

function displayFor(layout: KeyboardLayout, model: KeyboardModel) {
  if (!model.hasDisplay) return null;
  const m = boardMetrics(layout);
  return {
    x: model.knobs === 1 ? -0.9 : 0,
    y: FRAME_TOP + 0.012,
    z: m.knobZ,
    width: 3.8,
    height: 0.44,
  };
}

/* -------------------------------------------------------------------------- */
/* Local studio environment (no network requests)                             */
/* -------------------------------------------------------------------------- */

/**
 * Lightformers render into a local environment map inside drei's Environment,
 * giving cases and clear coats soft studio reflections without fetching an HDRI.
 */
function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1} background={false}>
      <Lightformer
        form="rect"
        intensity={2.6}
        color="#fff3e2"
        position={[0, 6, 3]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[12, 9, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.45}
        color="#ffd9b4"
        position={[-7, 3, 4]}
        rotation={[0, Math.PI / 2, 0]}
        scale={[9, 4, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.2}
        color="#d4e0ff"
        position={[7, 3, -3]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[9, 4, 1]}
      />
      <Lightformer
        form="ring"
        intensity={1.25}
        color="#ffb27a"
        position={[0, 1.5, 8]}
        rotation={[0, 0, 0]}
        scale={[4, 4, 1]}
      />
    </Environment>
  );
}

/* -------------------------------------------------------------------------- */
/* On-board OLED strip                                                        */
/* -------------------------------------------------------------------------- */

const OledStrip = memo(function OledStrip({
  text,
  width,
  height,
  position,
  accent,
}: {
  text: string;
  width: number;
  height: number;
  position: [number, number, number];
  accent: string;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#06070a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle pixel grid so the strip reads as an OLED panel.
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      for (let x = 0; x < canvas.width; x += 8) {
        ctx.fillRect(x, 0, 1, canvas.height);
      }

      const safeText = (text || "Press any key...").slice(0, 18);
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      let fontSize = 54;
      ctx.font = `700 ${fontSize}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
      while (
        fontSize > 24 &&
        ctx.measureText(safeText).width > canvas.width * 0.66
      ) {
        fontSize -= 3;
        ctx.font = `700 ${fontSize}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
      }
      ctx.fillStyle = accent;
      ctx.shadowColor = accent;
      ctx.shadowBlur = 14;
      ctx.fillText(safeText, 28, canvas.height / 2 + 2);
      ctx.shadowBlur = 0;

      ctx.textAlign = "right";
      ctx.font = `600 22px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
      ctx.fillStyle = "rgba(245,238,225,0.55)";
      ctx.fillText("TYPEWRIGHT", canvas.width - 26, canvas.height / 2 + 2);
    }
    const next = new THREE.CanvasTexture(canvas);
    next.colorSpace = THREE.SRGBColorSpace;
    next.anisotropy = 4;
    next.needsUpdate = true;
    return next;
  }, [text, accent]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
});

/* -------------------------------------------------------------------------- */
/* Materials                                                                  */
/* -------------------------------------------------------------------------- */

function createCaseMaterial(
  style: SceneStyle,
  palette: KeyboardModel["palette"],
): THREE.MeshPhysicalMaterial {
  const finish = style.caseFinish;
  if (style.caseMaterial === "wood") {
    return new THREE.MeshPhysicalMaterial({
      color: palette.case,
      map: getProceduralTexture("wood", "grain", 1, 1),
      normalMap: getProceduralTexture("wood", "normal", 1, 1),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: getProceduralTexture("wood", "roughness", 1, 1),
      roughness: 0.92,
      metalness: 0.02,
      clearcoat: finish === "gloss" ? 0.9 : finish === "brushed" ? 0.4 : 0.16,
      clearcoatRoughness: finish === "gloss" ? 0.08 : 0.4,
      envMapIntensity: 0.85,
    });
  }
  if (style.caseMaterial === "lacquer") {
    return new THREE.MeshPhysicalMaterial({
      color: palette.case,
      roughness: finish === "gloss" ? 0.22 : finish === "brushed" ? 0.36 : 0.52,
      metalness: 0.08,
      clearcoat: finish === "gloss" ? 1 : finish === "brushed" ? 0.7 : 0.36,
      clearcoatRoughness:
        finish === "gloss" ? 0.05 : finish === "brushed" ? 0.09 : 0.3,
      normalMap:
        finish === "matte" ? getProceduralTexture("bead", "normal", 1, 1) : null,
      normalScale: new THREE.Vector2(0.22, 0.22),
      envMapIntensity: 1.05,
    });
  }
  const kind: ProceduralTextureKind = finish === "brushed" ? "brushed" : "bead";
  const normalAmount = finish === "brushed" ? 0.6 : 0.34;
  return new THREE.MeshPhysicalMaterial({
    color: palette.case,
    metalness: finish === "matte" ? 0.82 : 0.94,
    roughness: finish === "gloss" ? 0.2 : finish === "brushed" ? 0.34 : 0.52,
    clearcoat: finish === "gloss" ? 1 : finish === "brushed" ? 0.36 : 0.08,
    clearcoatRoughness:
      finish === "gloss" ? 0.04 : finish === "brushed" ? 0.15 : 0.4,
    normalMap: getProceduralTexture(kind, "normal", 1, 1),
    normalScale: new THREE.Vector2(normalAmount, normalAmount),
    roughnessMap: getProceduralTexture(kind, "roughness", 1, 1),
    envMapIntensity: 1.15,
  });
}

function createPlateMaterial(
  style: SceneStyle,
  palette: KeyboardModel["palette"],
): THREE.MeshPhysicalMaterial {
  const kind = style.plateMaterial;
  const metalness = kind === "brass" ? 0.9 : kind === "alu" ? 0.72 : 0.08;
  const roughness =
    kind === "brass" ? 0.3 : kind === "alu" ? 0.46 : kind === "fr4" ? 0.78 : 0.68;
  const woven = kind === "fr4";
  return new THREE.MeshPhysicalMaterial({
    color: palette.plate,
    metalness,
    roughness,
    clearcoat: kind === "brass" ? 0.55 : 0.05,
    clearcoatRoughness: 0.2,
    normalMap: getProceduralTexture(woven ? "pbt" : "bead", "normal", 1, 1),
    normalScale: new THREE.Vector2(woven ? 0.5 : 0.3, woven ? 0.5 : 0.3),
    envMapIntensity: 1.0,
  });
}

type KeycapMaterialPool = {
  get: (color: string, lit: boolean) => THREE.MeshPhysicalMaterial;
  dispose: () => void;
};

function createKeycapMaterialPool(
  style: SceneStyle,
  palette: KeyboardModel["palette"],
): KeycapMaterialPool {
  const pool = new Map<string, THREE.MeshPhysicalMaterial>();
  const pbtNormal = getProceduralTexture("pbt", "normal", 1, 1);
  const gloss = style.keycapFinish === "gloss";
  const cutaway = style.cutaway;
  return {
    get(color, lit) {
      const key = `${color}|${lit ? 1 : 0}`;
      const existing = pool.get(key);
      if (existing) return existing;
      const material = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(color),
        roughness: cutaway ? 0.12 : gloss ? 0.3 : 0.6,
        metalness: 0,
        clearcoat: cutaway ? 1 : gloss ? 1 : 0.14,
        clearcoatRoughness: cutaway ? 0.06 : gloss ? 0.08 : 0.5,
        normalMap: cutaway ? null : pbtNormal,
        normalScale: new THREE.Vector2(0.34, 0.34),
        transparent: cutaway,
        opacity: cutaway ? 0.34 : 1,
        depthWrite: !cutaway,
        emissive: new THREE.Color(lit ? palette.glow : "#000000"),
        emissiveIntensity: lit ? 0.5 : 0,
        envMapIntensity: 0.95,
      });
      pool.set(key, material);
      return material;
    },
    dispose() {
      for (const material of pool.values()) material.dispose();
      pool.clear();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Keycap                                                                     */
/* -------------------------------------------------------------------------- */

type KeycapProps = {
  keySpec: KeyboardKey;
  width: number;
  height: number;
  color: string;
  baseY: number;
  capHeight: number;
  pressDepth: number;
  roundCaps: boolean;
  cutaway: boolean;
  capGeometry: THREE.BufferGeometry | null;
  legendGeometry: THREE.BufferGeometry;
  legendMaterial: THREE.Material;
  capMaterial: THREE.Material;
  pressed: boolean;
  onKeyPointerDown: (key: KeyboardKey) => void;
  onKeyPointerUp: (key: KeyboardKey) => void;
  onKeyClick: (key: KeyboardKey) => void;
};

const Keycap = memo(function Keycap({
  keySpec,
  width,
  height,
  baseY,
  capHeight,
  pressDepth,
  roundCaps,
  cutaway,
  capGeometry,
  legendGeometry,
  legendMaterial,
  capMaterial,
  pressed,
  onKeyPointerDown,
  onKeyPointerUp,
  onKeyClick,
}: KeycapProps) {
  const groupRef = useRef<THREE.Group>(null);
  const wx = keySpec.x - width / 2;
  const wz = keySpec.y - height / 2;

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const target = baseY - (pressed ? pressDepth : 0);
    group.position.y = THREE.MathUtils.damp(
      group.position.y,
      target,
      pressed ? 46 : 26,
      Math.min(delta, 0.05),
    );
  });

  const handleDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      onKeyPointerDown(keySpec);
    },
    [keySpec, onKeyPointerDown],
  );

  const handleUp = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      event.stopPropagation();
      onKeyPointerUp(keySpec);
    },
    [keySpec, onKeyPointerUp],
  );

  // R3F only measures drag distance (`delta`) on click events, so typing is
  // decided here: pointer-down + pointer-up within 5px is a tap, anything
  // further is an orbit drag and is ignored.
  const handleClick = useCallback(
    (event: ThreeEvent<MouseEvent>) => {
      event.stopPropagation();
      if (event.delta <= 5) onKeyClick(keySpec);
    },
    [keySpec, onKeyClick],
  );

  return (
    <group ref={groupRef} position={[wx, baseY, wz]}>
      {roundCaps || !capGeometry ? (
        <mesh
          castShadow
          receiveShadow
          material={capMaterial}
          onPointerDown={handleDown}
          onPointerUp={handleUp}
          onClick={handleClick}
        >
          <cylinderGeometry args={[0.35, 0.375, capHeight, 32]} />
        </mesh>
      ) : (
        <mesh
          geometry={capGeometry}
          material={capMaterial}
          castShadow
          receiveShadow
          onPointerDown={handleDown}
          onPointerUp={handleUp}
          onClick={handleClick}
        />
      )}
      <mesh
        geometry={legendGeometry}
        material={legendMaterial}
        position={[0, roundCaps ? capHeight / 2 + 0.008 : 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => null}
      />
      {cutaway && !roundCaps && (
        <mesh position={[0, -capHeight / 2 + 0.085, 0]} castShadow>
          <boxGeometry args={[0.16, 0.17, 0.16]} />
          <meshStandardMaterial
            color="#d9552f"
            roughness={0.45}
            metalness={0.05}
          />
        </mesh>
      )}
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Rotary knob                                                                */
/* -------------------------------------------------------------------------- */

function Knob({
  position,
  radius,
  height,
  degrees,
  bodyMaterial,
  inlayMaterial,
  pointerMaterial,
  collarMaterial,
}: {
  position: [number, number, number];
  radius: number;
  height: number;
  degrees: number;
  bodyMaterial: THREE.Material;
  inlayMaterial: THREE.Material;
  pointerMaterial: THREE.Material;
  collarMaterial: THREE.Material;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const current = useRef(degrees * DEG2RAD);
  const target = degrees * DEG2RAD;

  const knobGeometry = useMemo(
    () => createKnobGeometry({ radius, height, ridges: 24, segments: 96 }),
    [radius, height],
  );
  useEffect(() => () => knobGeometry.dispose(), [knobGeometry]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    current.current = THREE.MathUtils.damp(
      current.current,
      target,
      14,
      Math.min(delta, 0.05),
    );
    group.rotation.y = current.current;
  });

  return (
    <group position={position}>
      {/* Collar seated on the top bezel */}
      <mesh
        position={[0, -height / 2 - 0.02, 0]}
        castShadow
        receiveShadow
        material={collarMaterial}
      >
        <cylinderGeometry args={[radius + 0.06, radius + 0.085, 0.05, 48]} />
      </mesh>
      <group ref={groupRef}>
        {/* Lathed, knurled body */}
        <mesh
          geometry={knobGeometry}
          position={[0, -height / 2, 0]}
          material={bodyMaterial}
          castShadow
          receiveShadow
        />
        {/* Top inlay disc */}
        <mesh
          position={[0, height / 2 + 0.002, 0]}
          material={inlayMaterial}
          castShadow
        >
          <cylinderGeometry args={[radius * 0.68, radius * 0.72, 0.03, 48]} />
        </mesh>
        {/* Pointer bar makes rotation visible */}
        <mesh
          position={[0, height / 2 + 0.022, radius * 0.42]}
          material={pointerMaterial}
        >
          <boxGeometry args={[0.05, 0.02, radius * 0.52]} />
        </mesh>
      </group>
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Board assembly                                                             */
/* -------------------------------------------------------------------------- */

type BoardProps = {
  model: KeyboardModel;
  layout: KeyboardLayout;
  pressedCodes: ReadonlySet<string>;
  liveKey: string;
  knobDegrees: number[];
  onKeyPointerDown: (key: KeyboardKey) => void;
  onKeyPointerUp: (key: KeyboardKey) => void;
  onKeyClick: (key: KeyboardKey) => void;
};

const Board = memo(function Board({
  model,
  layout,
  pressedCodes,
  liveKey,
  knobDegrees,
  onKeyPointerDown,
  onKeyPointerUp,
  onKeyClick,
}: BoardProps) {
  const palette = model.palette;
  const metrics = useMemo(() => boardMetrics(layout), [layout]);
  const style = useMemo(() => resolveSceneStyle(model), [model]);
  const { width: caseW, depth: caseD, centerZ } = metrics;

  /* ----------------------------- Geometry -------------------------------- */

  const bodyGeometry = useMemo(() => {
    const shape = style.caseShape;
    const outerCorner = shape === "angular" ? 0.26 : 0.18;
    const shell = createCaseShellGeometry({
      width: caseW,
      height: BODY_TOP - BODY_BOTTOM,
      depth: caseD,
      shape,
      corner: outerCorner,
      bevel: 0.03,
    });
    const frame = createFrameRingGeometry({
      outerWidth: caseW,
      outerDepth: caseD,
      innerWidth: layout.width + 0.22,
      innerDepth: layout.height + 0.16,
      height: FRAME_HEIGHT,
      shape,
      corner: outerCorner,
      innerCorner: 0.1,
      holeCenterY: centerZ,
      bevel: 0.018,
    });
    const seam = createFrameRingGeometry({
      outerWidth: caseW + 0.022,
      outerDepth: caseD + 0.022,
      innerWidth: caseW - 0.14,
      innerDepth: caseD - 0.14,
      height: 0.016,
      shape,
      corner: outerCorner + 0.012,
      innerCorner: 0.14,
      bevel: 0.004,
    });
    return { shell, frame, seam };
  }, [caseW, caseD, layout.width, layout.height, centerZ, style.caseShape]);

  useEffect(
    () => () => {
      bodyGeometry.shell.dispose();
      bodyGeometry.frame.dispose();
      bodyGeometry.seam.dispose();
    },
    [bodyGeometry],
  );

  const capGeometryByCode = useMemo(() => {
    const map = new Map<string, THREE.BufferGeometry>();
    if (style.roundCaps) return map;
    const pool = new Map<string, THREE.BufferGeometry>();
    for (const k of layout.keys) {
      const { w, d } = capFootprint(k);
      const poolKey = `${style.profile}|${k.row}|${w.toFixed(3)}|${d.toFixed(3)}`;
      let geometry = pool.get(poolKey);
      if (!geometry) {
        geometry = createKeycapGeometry({
          w,
          d,
          h: keycapHeightFor(style.profile, clampRow(k.row)),
          row: k.row,
          profile: style.profile,
          segments: style.profile === "low" ? 3 : 5,
        });
        pool.set(poolKey, geometry);
      }
      map.set(k.code, geometry);
    }
    return map;
  }, [layout, style.profile, style.roundCaps]);

  useEffect(
    () => () => {
      const disposed = new Set<THREE.BufferGeometry>();
      for (const geometry of capGeometryByCode.values()) {
        if (disposed.has(geometry)) continue;
        disposed.add(geometry);
        geometry.dispose();
      }
    },
    [capGeometryByCode],
  );

  const atlas = useMemo<LegendAtlas>(
    () =>
      getLegendAtlas(
        `${model.id}:${layout.kind}:${style.legendStyle}:${style.subLegends}:${palette.legend}:${palette.legendSoft}`,
        layout,
        palette.legend,
        palette.legendSoft,
        { style: style.legendStyle, subLegends: style.subLegends },
      ),
    [
      model.id,
      layout,
      style.legendStyle,
      style.subLegends,
      palette.legend,
      palette.legendSoft,
    ],
  );

  const legendMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: atlas.texture,
        transparent: true,
        alphaTest: 0.03,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [atlas],
  );
  useEffect(() => () => legendMaterial.dispose(), [legendMaterial]);

  const legendGeometryByCode = useMemo(() => {
    const map = new Map<string, THREE.BufferGeometry>();
    const spec = KEYCAP_PROFILE_SPECS[style.profile];
    for (const k of layout.keys) {
      const rect = rectForKey(atlas, k);
      if (style.roundCaps) {
        map.set(k.code, createLegendGeometry(rect, 0.64));
      } else {
        const { w, d } = capFootprint(k);
        map.set(
          k.code,
          createSculptedLegendGeometry(
            rect,
            spec.legendSize,
            {
              w,
              d,
              h: keycapHeightFor(style.profile, clampRow(k.row)),
              row: k.row,
              profile: style.profile,
            },
            4,
          ),
        );
      }
    }
    return map;
  }, [atlas, layout, style.profile, style.roundCaps]);

  useEffect(
    () => () => {
      for (const geometry of legendGeometryByCode.values()) geometry.dispose();
    },
    [legendGeometryByCode],
  );

  /* ----------------------------- Materials ------------------------------- */

  const materials = useMemo(() => {
    const caseMaterial = createCaseMaterial(style, palette);
    const plateMaterial = createPlateMaterial(style, palette);
    const seamMaterial = new THREE.MeshStandardMaterial({
      color: "#17120e",
      roughness: 0.62,
      metalness: 0.55,
    });
    const rubberMaterial = new THREE.MeshStandardMaterial({
      color: "#0d0c0c",
      roughness: 0.92,
      metalness: 0.02,
    });
    const accentBarMaterial = new THREE.MeshStandardMaterial({
      color: palette.knobRing,
      emissive: palette.glow,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.3,
    });
    const usbDarkMaterial = new THREE.MeshStandardMaterial({
      color: "#08090a",
      roughness: 0.5,
      metalness: 0.4,
    });
    const usbTongueMaterial = new THREE.MeshStandardMaterial({
      color: "#8d8f94",
      roughness: 0.3,
      metalness: 0.9,
    });
    const wristMaterial = new THREE.MeshPhysicalMaterial({
      color: "#1c1917",
      roughness: 0.86,
      metalness: 0.02,
      normalMap: getProceduralTexture("leather", "normal", 1, 1),
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: getProceduralTexture("leather", "roughness", 1, 1),
      clearcoat: 0.08,
      clearcoatRoughness: 0.6,
      envMapIntensity: 0.7,
    });
    const knobBodyMaterial = new THREE.MeshPhysicalMaterial({
      color: palette.knob,
      roughness: 0.3,
      metalness: 0.86,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
      normalMap: getProceduralTexture("bead", "normal", 1, 1),
      normalScale: new THREE.Vector2(0.25, 0.25),
      envMapIntensity: 1.1,
    });
    const knobInlayMaterial = new THREE.MeshPhysicalMaterial({
      color: palette.knobRing,
      roughness: 0.26,
      metalness: 0.55,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color(palette.glow),
      emissiveIntensity: 0.08,
    });
    const knobPointerMaterial = new THREE.MeshStandardMaterial({
      color: palette.glow,
      emissive: new THREE.Color(palette.glow),
      emissiveIntensity: 1.1,
      roughness: 0.4,
      metalness: 0.2,
    });
    const knobCollarMaterial = new THREE.MeshStandardMaterial({
      color: "#2b2622",
      roughness: 0.4,
      metalness: 0.7,
    });
    const switchHousingMaterial = new THREE.MeshPhysicalMaterial({
      color: getSwitch(model.switchId).swatch,
      roughness: 0.2,
      metalness: 0,
      clearcoat: 0.7,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const capPool = createKeycapMaterialPool(style, palette);
    return {
      caseMaterial,
      plateMaterial,
      seamMaterial,
      rubberMaterial,
      accentBarMaterial,
      usbDarkMaterial,
      usbTongueMaterial,
      wristMaterial,
      knobBodyMaterial,
      knobInlayMaterial,
      knobPointerMaterial,
      knobCollarMaterial,
      switchHousingMaterial,
      capPool,
    };
  }, [style, palette, model.switchId]);

  useEffect(
    () => () => {
      materials.caseMaterial.dispose();
      materials.plateMaterial.dispose();
      materials.seamMaterial.dispose();
      materials.rubberMaterial.dispose();
      materials.accentBarMaterial.dispose();
      materials.usbDarkMaterial.dispose();
      materials.usbTongueMaterial.dispose();
      materials.wristMaterial.dispose();
      materials.knobBodyMaterial.dispose();
      materials.knobInlayMaterial.dispose();
      materials.knobPointerMaterial.dispose();
      materials.knobCollarMaterial.dispose();
      materials.switchHousingMaterial.dispose();
      materials.capPool.dispose();
    },
    [materials],
  );

  /* ------------------------------ Layout --------------------------------- */

  const knobs = useMemo(() => knobsFor(layout, model), [layout, model]);
  const display = useMemo(() => displayFor(layout, model), [layout, model]);
  const bodyCenterY = (BODY_TOP + BODY_BOTTOM) / 2;
  const bodyHeight = BODY_TOP - BODY_BOTTOM;
  const pressDepth = style.profile === "low" ? 0.04 : style.roundCaps ? 0.055 : 0.07;
  const wristZ = layout.height / 2 + BOTTOM_BEZEL + 0.74;
  const backZ = -layout.height / 2 - TOP_BEZEL;

  const footXs = [-(caseW / 2 - 0.6), caseW / 2 - 0.6];
  const footZs = [centerZ - (caseD / 2 - 0.5), centerZ + (caseD / 2 - 0.5)];

  return (
    <group>
      {/* Case body (rounded bevel or angular chamfer) */}
      <mesh
        geometry={bodyGeometry.shell}
        position={[0, bodyCenterY, centerZ]}
        material={materials.caseMaterial}
        castShadow
        receiveShadow
      />

      {/* Top frame with recessed plate opening */}
      <mesh
        geometry={bodyGeometry.frame}
        position={[0, BODY_TOP + FRAME_HEIGHT / 2 + 0.002, centerZ]}
        material={materials.caseMaterial}
        castShadow
        receiveShadow
      />

      {/* Shadow-gap seam around the lower shell */}
      <mesh
        geometry={bodyGeometry.seam}
        position={[0, BODY_BOTTOM + bodyHeight * 0.3, centerZ]}
        material={materials.seamMaterial}
        castShadow
      />

      {/* Recessed switch plate */}
      <RoundedBox
        args={[layout.width + 0.32, 0.045, layout.height + 0.26]}
        radius={0.08}
        smoothness={2}
        position={[0, PLATE_TOP - 0.0225, 0]}
        material={materials.plateMaterial}
        receiveShadow
      />

      {/* Front accent light bar set into the lower bezel */}
      <mesh
        position={[0, FRAME_TOP + 0.004, layout.height / 2 + BOTTOM_BEZEL * 0.56]}
        material={materials.accentBarMaterial}
        raycast={() => null}
      >
        <boxGeometry args={[2.2, 0.022, 0.05]} />
      </mesh>

      {/* Rubber feet */}
      {footXs.map((x) =>
        footZs.map((z) => (
          <mesh
            key={`${x}:${z}`}
            position={[x, GROUND_Y + 0.0225, z]}
            material={materials.rubberMaterial}
          >
            <cylinderGeometry args={[0.2, 0.22, 0.045, 20]} />
          </mesh>
        )),
      )}

      {/* USB-C port on the back edge */}
      <RoundedBox
        args={[0.5, 0.17, 0.06]}
        radius={0.05}
        smoothness={2}
        position={[0, BODY_BOTTOM + 0.17, backZ + 0.005]}
        material={materials.usbDarkMaterial}
      />
      <RoundedBox
        args={[0.34, 0.062, 0.07]}
        radius={0.028}
        smoothness={2}
        position={[0, BODY_BOTTOM + 0.17, backZ + 0.01]}
        material={materials.usbTongueMaterial}
      />

      {/* Cutaway: translucent switch housings under the transparent caps */}
      {style.cutaway &&
        !style.roundCaps &&
        layout.keys.map((k) => (
          <group
            key={`housing-${k.code}`}
            position={[
              k.x - layout.width / 2,
              PLATE_TOP,
              k.y - layout.height / 2,
            ]}
          >
            <mesh
              position={[0, 0.088, 0]}
              material={materials.switchHousingMaterial}
              castShadow
            >
              <boxGeometry args={[0.46, 0.176, 0.46]} />
            </mesh>
            <mesh
              position={[0, 0.18, 0]}
              material={materials.switchHousingMaterial}
            >
              <boxGeometry args={[0.34, 0.036, 0.34]} />
            </mesh>
          </group>
        ))}

      {/* Keycaps */}
      {layout.keys.map((k) => {
        const painted = style.painted[k.code];
        const modifierLike = k.sound !== "normal" && k.sound !== "spacebar";
        const accent = model.accentKeys.includes(k.code);
        const color =
          painted ?? (accent ? palette.accent : modifierLike ? palette.keyMod : palette.keyBase);
        const capHeight = keyHeightFor(model, style, k.row);
        const pressed = pressedCodes.has(k.code);
        const legendGeometry =
          legendGeometryByCode.get(k.code) ?? legendGeometryByCode.values().next().value!;
        return (
          <Keycap
            key={k.code}
            keySpec={k}
            width={layout.width}
            height={layout.height}
            color={color}
            baseY={KEY_BOTTOM + capHeight / 2}
            capHeight={capHeight}
            pressDepth={pressDepth}
            roundCaps={style.roundCaps}
            cutaway={style.cutaway}
            capGeometry={capGeometryByCode.get(k.code) ?? null}
            legendGeometry={legendGeometry}
            legendMaterial={legendMaterial}
            capMaterial={materials.capPool.get(color, pressed)}
            pressed={pressed}
            onKeyPointerDown={onKeyPointerDown}
            onKeyPointerUp={onKeyPointerUp}
            onKeyClick={onKeyClick}
          />
        );
      })}

      {/* Rotary knobs */}
      {knobs.map((knob, index) => (
        <Knob
          key={index}
          position={[knob.x, knob.y, knob.z]}
          radius={metrics.knobRadius}
          height={metrics.knobHeight}
          degrees={knobDegrees[index] ?? 0}
          bodyMaterial={materials.knobBodyMaterial}
          inlayMaterial={materials.knobInlayMaterial}
          pointerMaterial={materials.knobPointerMaterial}
          collarMaterial={materials.knobCollarMaterial}
        />
      ))}

      {/* OLED key display */}
      {display && (
        <OledStrip
          text={liveKey}
          width={display.width}
          height={display.height}
          position={[display.x, display.y, display.z]}
          accent={palette.glow}
        />
      )}

      {/* Padded wrist rest for gaming-style boards */}
      {model.wristRest && (
        <RoundedBox
          args={[caseW - 0.5, 0.34, 1.5]}
          radius={0.14}
          smoothness={3}
          position={[0, -0.25, wristZ]}
          material={materials.wristMaterial}
          castShadow
          receiveShadow
        />
      )}
    </group>
  );
});

/* -------------------------------------------------------------------------- */
/* Desk mat + planar reflection                                               */
/* -------------------------------------------------------------------------- */

/** Soft elliptical mask so the desk reflection fades into the stage backdrop. */
function useDeskMask(): THREE.DataTexture {
  const mask = useMemo(() => {
    const size = 64;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x / (size - 1)) * 2 - 1;
        const dy = (y / (size - 1)) * 2 - 1;
        const r = Math.min(1, Math.hypot(dx, dy));
        const t = Math.min(1, Math.max(0, (r - 0.42) / 0.58));
        const alpha = 1 - t * t * (3 - 2 * t);
        const i = (y * size + x) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = Math.round(alpha * 255);
      }
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, []);
  useEffect(() => () => mask.dispose(), [mask]);
  return mask;
}

function DeskStage({
  reflect,
  quality,
  centerZ,
}: {
  reflect: boolean;
  quality: GpuTier;
  centerZ: number;
}) {
  const mask = useDeskMask();
  // Without the planar reflector there is no desk surface: the matte CSS
  // backdrop and contact shadows already ground the board and keep the
  // warm radial falloff intact on weaker GPUs and reduced-motion setups.
  if (!reflect) return null;
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, GROUND_Y, centerZ + 0.35]}
      receiveShadow
    >
      <planeGeometry args={[58, 42]} />
      <MeshReflectorMaterial
        resolution={quality === "high" ? 384 : 256}
        blur={[260, 90]}
        mixBlur={0.85}
        mixStrength={1.7}
        mixContrast={1}
        depthScale={0.9}
        minDepthThreshold={0.35}
        maxDepthThreshold={1.4}
        color="#1c130d"
        metalness={0.45}
        roughness={0.85}
        transparent
        opacity={0.92}
        alphaMap={mask}
        depthWrite={false}
      />
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene with camera rig, orbit, zoom, shadows and projection reporting       */
/* -------------------------------------------------------------------------- */

type SceneProps = {
  model: KeyboardModel;
  pressedCodes: ReadonlySet<string>;
  liveKey: string;
  knobDegrees: number[];
  resetSignal: number;
  reducedMotion: boolean;
  orbitRef: RefObject<OrbitInput>;
  onKeyPointerDown: (key: KeyboardKey) => void;
  onKeyPointerUp: (key: KeyboardKey) => void;
  onKeyClick: (key: KeyboardKey) => void;
  onProjection: (projection: KeyboardProjection) => void;
  onReady: () => void;
};

function fitZoomFor(
  viewportW: number,
  viewportH: number,
  layout: KeyboardLayout,
  model: KeyboardModel,
  style: SceneStyle,
): number {
  const boardW = layout.width + SIDE_BEZEL * 2 + 1.3;
  const extraDepth =
    (model.wristRest ? 1.7 : 0) + TOP_BEZEL + BOTTOM_BEZEL + 0.9;
  const capExtra = Math.max(0, maxCapHeight(style) - 0.52);
  const depth = layout.height + extraDepth + capExtra;
  const projectedDepth =
    depth * Math.sin(CAMERA_ELEVATION) + 1.7 * Math.cos(CAMERA_ELEVATION);
  const byWidth = viewportW / boardW;
  const byHeight = viewportH / (projectedDepth * 1.08);
  return Math.max(4, Math.min(byWidth, byHeight));
}

function SceneContent({
  model,
  pressedCodes,
  liveKey,
  knobDegrees,
  resetSignal,
  reducedMotion,
  orbitRef,
  onKeyPointerDown,
  onKeyPointerUp,
  onKeyClick,
  onProjection,
  onReady,
}: SceneProps) {
  const { camera, size, gl } = useThree();
  const cameraRef = useRef(camera);
  const rigRef = useRef<THREE.Group>(null);

  const layout = useMemo(() => buildKeyboardLayout(model.layout), [model.layout]);
  const style = useMemo(() => resolveSceneStyle(model), [model]);
  const metrics = useMemo(() => boardMetrics(layout), [layout]);
  const knobs = useMemo(() => knobsFor(layout, model), [layout, model]);
  const quality = useMemo<GpuTier>(() => detectGpuTier(), []);
  const reflect = quality === "high" && !reducedMotion;

  // Shared procedural maps live for exactly as long as the scene is mounted.
  useEffect(() => acquireProceduralTextures(), []);

  const yaw = useRef(0);
  const pitch = useRef(0);
  const zoom = useRef(1);
  const target = useRef({ yaw: 0, pitch: 0, zoom: 1 });
  const velocity = useRef({ yaw: 0, pitch: 0 });
  const dirtyProjection = useRef(true);
  const lastProjectionKey = useRef("");
  const projectionVector = useRef(new THREE.Vector3());

  // Keep latest callbacks reachable without making every keycap re-render.
  const downRef = useRef(onKeyPointerDown);
  const upRef = useRef(onKeyPointerUp);
  const clickRef = useRef(onKeyClick);
  const projectionRef = useRef(onProjection);
  const readyRef = useRef(onReady);
  useEffect(() => {
    downRef.current = onKeyPointerDown;
    upRef.current = onKeyPointerUp;
    clickRef.current = onKeyClick;
    projectionRef.current = onProjection;
    readyRef.current = onReady;
  }, [onKeyPointerDown, onKeyPointerUp, onKeyClick, onProjection, onReady]);

  const handleKeyDown = useCallback((k: KeyboardKey) => {
    downRef.current(k);
  }, []);
  const handleKeyUp = useCallback((k: KeyboardKey) => {
    upRef.current(k);
  }, []);
  const handleKeyClick = useCallback((k: KeyboardKey) => {
    clickRef.current(k);
  }, []);

  // Static camera vantage point; the board rig rotates underneath it.
  useLayoutEffect(() => {
    const cam = cameraRef.current;
    cam.position.set(0, 11.5, 13);
    cam.lookAt(0, 0.15, 0.25);
    cam.updateProjectionMatrix();
  }, []);

  // Zoom with the wheel without scrolling the page while over the keyboard.
  useEffect(() => {
    const canvas = gl.domElement;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0011);
      target.current.zoom = clamp(target.current.zoom * factor, 0.62, 1.95);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [gl]);

  // Reset view requested from the toolbar button.
  useEffect(() => {
    target.current = { yaw: 0, pitch: 0, zoom: 1 };
    velocity.current = { yaw: 0, pitch: 0 };
    dirtyProjection.current = true;
  }, [resetSignal]);

  // New model, style or viewport size: refresh projection hotspots.
  useEffect(() => {
    dirtyProjection.current = true;
  }, [
    size.width,
    size.height,
    model.id,
    model.layout,
    model.keycapProfile,
    model.roundCaps,
    model.caseShape,
    layout,
    style,
  ]);

  // Defer "ready" until after the first painted frame so the loader fades
  // into a real scene instead of an empty canvas.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => readyRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const rig = rigRef.current;
    if (!rig) return;

    const orbit = orbitRef.current;
    if (orbit.dragging) {
      if (orbit.dx !== 0 || orbit.dy !== 0) {
        const dYaw = orbit.dx * 0.0062;
        const dPitch = orbit.dy * 0.0042;
        target.current.yaw = clamp(target.current.yaw + dYaw, -0.95, 0.95);
        target.current.pitch = clamp(target.current.pitch + dPitch, -0.3, 0.42);
        if (!reducedMotion) {
          velocity.current.yaw = clamp(dYaw / Math.max(dt, 0.008), -3.2, 3.2);
          velocity.current.pitch = clamp(
            dPitch / Math.max(dt, 0.008),
            -2.4,
            2.4,
          );
        }
        dirtyProjection.current = true;
      }
      orbit.dx = 0;
      orbit.dy = 0;
    } else if (!reducedMotion) {
      if (
        Math.abs(velocity.current.yaw) > 0.005 ||
        Math.abs(velocity.current.pitch) > 0.005
      ) {
        target.current.yaw = clamp(
          target.current.yaw + velocity.current.yaw * dt,
          -0.95,
          0.95,
        );
        target.current.pitch = clamp(
          target.current.pitch + velocity.current.pitch * dt,
          -0.3,
          0.42,
        );
        dirtyProjection.current = true;
      }
      const decay = Math.exp(-5.2 * dt);
      velocity.current.yaw *= decay;
      velocity.current.pitch *= decay;
    } else {
      velocity.current.yaw = 0;
      velocity.current.pitch = 0;
    }

    const smooth = reducedMotion ? 30 : 9.5;
    const nextYaw = THREE.MathUtils.damp(yaw.current, target.current.yaw, smooth, dt);
    const nextPitch = THREE.MathUtils.damp(
      pitch.current,
      target.current.pitch,
      smooth,
      dt,
    );
    const nextZoom = THREE.MathUtils.damp(zoom.current, target.current.zoom, 10, dt);
    if (
      Math.abs(nextYaw - yaw.current) > 1e-4 ||
      Math.abs(nextPitch - pitch.current) > 1e-4 ||
      Math.abs(nextZoom - zoom.current) > 1e-4
    ) {
      dirtyProjection.current = true;
    }
    yaw.current = nextYaw;
    pitch.current = nextPitch;
    zoom.current = nextZoom;
    rig.rotation.set(pitch.current, yaw.current, 0);

    const fit = fitZoomFor(size.width, size.height, layout, model, style);
    const ortho = cameraRef.current as THREE.OrthographicCamera;
    const nextCameraZoom = fit * zoom.current;
    if (Math.abs(ortho.zoom - nextCameraZoom) > 1e-4) {
      ortho.zoom = nextCameraZoom;
      ortho.updateProjectionMatrix();
    }

    if (!dirtyProjection.current) return;
    dirtyProjection.current = false;
    rig.updateWorldMatrix(true, false);
    ortho.updateMatrixWorld();

    const project = (x: number, y: number, z: number) => {
      const v = projectionVector.current.set(x, y, z);
      v.applyMatrix4(rig.matrixWorld);
      v.project(ortho);
      return {
        x: Math.round((v.x * 0.5 + 0.5) * size.width * 10) / 10,
        y: Math.round((-v.y * 0.5 + 0.5) * size.height * 10) / 10,
      };
    };

    const keys: Record<string, { x: number; y: number }> = {};
    for (const k of layout.keys) {
      keys[k.code] = project(
        k.x - layout.width / 2,
        KEY_BOTTOM + keyHeightFor(model, style, k.row),
        k.y - layout.height / 2,
      );
    }
    const projectedKnobs = knobs.map((knob) =>
      project(knob.x, knob.y + metrics.knobHeight / 2, knob.z),
    );

    const signature = [
      size.width,
      size.height,
      Math.round(yaw.current * 500),
      Math.round(pitch.current * 500),
      Math.round(zoom.current * 200),
      model.id,
      layout.kind,
      style.profile,
      style.roundCaps ? "r" : "s",
      model.customBuild ? "c" : "p",
    ].join("|");
    if (signature === lastProjectionKey.current) return;
    lastProjectionKey.current = signature;
    projectionRef.current({ knobs: projectedKnobs, keys });
  });

  const shadowSpan = Math.max(
    11,
    (metrics.width / 2) * 1.05 + 2.2,
    (metrics.depth / 2 + (model.wristRest ? 1.6 : 0)) * 1.05 + 2.2,
  );
  const shadowRes = quality === "high" ? 2048 : 1024;
  const centerZ = metrics.centerZ;
  const contactScale: [number, number] = [
    metrics.width * 1.5,
    (metrics.depth + (model.wristRest ? 1.6 : 0)) * 1.55,
  ];

  return (
    <>
      <StudioEnvironment />
      <ambientLight intensity={0.3} />
      <hemisphereLight args={["#fff1dd", "#2a1c12", 0.5]} />
      <directionalLight
        position={[7, 15, 8]}
        intensity={2.35}
        color="#fff2e0"
        castShadow
        shadow-mapSize-width={shadowRes}
        shadow-mapSize-height={shadowRes}
        shadow-radius={quality === "high" ? 3.5 : 2}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan}
        shadow-camera-bottom={-shadowSpan}
        shadow-camera-near={1}
        shadow-camera-far={48}
        shadow-bias={-0.0004}
        shadow-normalBias={0.028}
      />
      <directionalLight position={[-8, 6, -6]} intensity={0.5} color="#cfdcff" />

      <group ref={rigRef}>
        <Board
          model={model}
          layout={layout}
          pressedCodes={pressedCodes}
          liveKey={liveKey}
          knobDegrees={knobDegrees}
          onKeyPointerDown={handleKeyDown}
          onKeyPointerUp={handleKeyUp}
          onKeyClick={handleKeyClick}
        />
      </group>

      {/* Desk plane: matte without reflection; planar mirror on capable GPUs */}
      <DeskStage reflect={reflect} quality={quality} centerZ={centerZ} />

      <ContactShadows
        key={`${model.id}:${layout.kind}:${model.knobs}:${model.wristRest ? 1 : 0}:${model.customBuild ? "c" : "p"}`}
        position={[
          0,
          GROUND_Y + 0.012,
          centerZ + (model.wristRest ? 0.55 : 0),
        ]}
        scale={contactScale}
        opacity={0.58}
        blur={2.4}
        far={2.8}
        resolution={quality === "high" ? 512 : 256}
        frames={1}
        color="#150c06"
        depthWrite={false}
      />
    </>
  );
}

export default function KeyboardScene(props: SceneProps) {
  const quality = useMemo<GpuTier>(() => detectGpuTier(), []);
  return (
    <Canvas
      orthographic
      shadows="percentage"
      dpr={quality === "low" ? [1, 1.25] : [1, 1.75]}
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
        // Lets the Builder snapshot the frame into "Download PNG".
        preserveDrawingBuffer: true,
      }}
      camera={{
        position: [0, 11.5, 13],
        zoom: 40,
        near: 0.1,
        far: 100,
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <SceneContent {...props} />
    </Canvas>
  );
}
