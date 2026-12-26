import * as THREE from "three";
import type { KeyboardKey } from "@/lib/keyboard/layouts";
import type { LegendRect } from "./legend-atlas";

/* -------------------------------------------------------------------------- */
/* Keycap profiles                                                            */
/* -------------------------------------------------------------------------- */

export type ProfileId = "cherry" | "oem" | "sa" | "low";

export type KeycapProfileSpec = {
  id: ProfileId;
  label: string;
  /** Cap height per keyboard row (0 = function row .. 4 = bottom row). */
  heights: [number, number, number, number, number];
  /** How much the top face narrows relative to the bottom footprint. */
  topScale: number;
  /** Side-wall inset from the key cell edge at the bottom. */
  bottomInset: number;
  /** Bottom corner radius. */
  cornerRadius: number;
  /** Concave dish depth on the top face. */
  dish: number;
  /** Per-row top tilt: positive raises the back edge, negative the front. */
  tilts: [number, number, number, number, number];
  /** Legend plane size for sculpted caps (in key units). */
  legendSize: number;
};

export const KEYCAP_PROFILE_SPECS: Record<ProfileId, KeycapProfileSpec> = {
  cherry: {
    id: "cherry",
    label: "Cherry",
    heights: [0.54, 0.56, 0.52, 0.48, 0.5],
    topScale: 0.73,
    bottomInset: 0.05,
    cornerRadius: 0.09,
    dish: 0.014,
    tilts: [0.05, 0.045, -0.005, -0.04, -0.06],
    legendSize: 0.68,
  },
  oem: {
    id: "oem",
    label: "OEM",
    heights: [0.64, 0.64, 0.6, 0.56, 0.58],
    topScale: 0.67,
    bottomInset: 0.055,
    cornerRadius: 0.085,
    dish: 0.018,
    tilts: [0.065, 0.055, -0.01, -0.05, -0.075],
    legendSize: 0.66,
  },
  sa: {
    id: "sa",
    label: "SA Tall",
    heights: [0.84, 0.8, 0.76, 0.72, 0.76],
    topScale: 0.62,
    bottomInset: 0.07,
    cornerRadius: 0.125,
    dish: 0.028,
    tilts: [0.085, 0.07, -0.01, -0.06, -0.09],
    legendSize: 0.62,
  },
  low: {
    id: "low",
    label: "Low-profile",
    heights: [0.3, 0.3, 0.3, 0.3, 0.3],
    topScale: 0.86,
    bottomInset: 0.05,
    cornerRadius: 0.07,
    dish: 0.006,
    tilts: [0, 0, 0, 0, 0],
    legendSize: 0.72,
  },
};

export function clampRow(row: number): number {
  return Math.max(0, Math.min(4, Math.round(row)));
}

export function keycapHeightFor(profile: ProfileId, row: number): number {
  return KEYCAP_PROFILE_SPECS[profile].heights[clampRow(row)];
}

/** Per-key tilt for the profile/row (back edge positive). */
function rowTilt(profile: ProfileId, row: number): number {
  return KEYCAP_PROFILE_SPECS[profile].tilts[clampRow(row)];
}

/** Shared row heights for the whole layout (used for projection hotspots). */
export function profileMaxHeight(profile: ProfileId): number {
  return Math.max(...KEYCAP_PROFILE_SPECS[profile].heights);
}

type RingSpec = {
  /** Half width / half depth of the rounded rectangle. */
  hw: number;
  hd: number;
  radius: number;
  /** Height of the ring centre line (before tilt). */
  y: number;
  /** Tilt factor applied as tilt * (-z / topHalfD). */
  tilt: number;
  /** Normalised scale used for the dish height (null = not on the dish). */
  dishScale: number | null;
  /** Keycap top half depth, for normalising tilt. */
  topHalfD: number;
  /** Dish depth and profile for computing the top height (0 for side rings). */
  dish: number;
};

type RingPoint = { x: number; z: number };

function roundedRectRing(
  hw: number,
  hd: number,
  radius: number,
  segments: number,
): RingPoint[] {
  const r = Math.max(0.0001, Math.min(radius, hw, hd));
  const cx = hw - r;
  const cz = hd - r;
  const corners = [
    { x: cx, z: cz, start: 0 },
    { x: -cx, z: cz, start: Math.PI / 2 },
    { x: -cx, z: -cz, start: Math.PI },
    { x: cx, z: -cz, start: Math.PI * 1.5 },
  ];
  const points: RingPoint[] = [];
  for (const corner of corners) {
    for (let i = 0; i <= segments; i++) {
      const angle = corner.start + (i / segments) * (Math.PI / 2);
      points.push({
        x: corner.x + Math.cos(angle) * r,
        z: corner.z + Math.sin(angle) * r,
      });
    }
  }
  return points;
}

/**
 * Height of the dished top surface at cap-local (x, z) for a sculpted cap.
 * Shared by the geometry builder and the legend plane so legends hug the dish.
 */
export function keycapTopSurfaceY(
  x: number,
  z: number,
  spec: KeycapProfileSpec,
  row: number,
  h: number,
  topHalfW: number,
  topHalfD: number,
): number {
  const sx = Math.min(1, Math.abs(x / topHalfW));
  const sz = Math.min(1, Math.abs(z / topHalfD));
  // The dish rings are concentric rounded rectangles scaled by `dishScale`;
  // the Chebyshev-style radius matches those rings closely enough for the
  // legend plane to sit flush on the dished top.
  const s = Math.min(1, Math.max(sx, sz));
  const dishDrop = spec.dish * (1 - s * s);
  const tilt = rowTilt(spec.id, row);
  return h / 2 - dishDrop + tilt * (-z / topHalfD);
}

export type KeycapGeometryParams = {
  w: number;
  d: number;
  h: number;
  row: number;
  profile: ProfileId;
  /** Arc segments per rounded corner (higher = smoother silhouette). */
  segments?: number;
};

/**
 * High-poly sculpted keycap: tapered skirt from the plate, rounded top rim,
 * concave dished top with per-row sculpted tilt and height, closed bottom.
 */
export function createKeycapGeometry({
  w,
  d,
  h,
  row,
  profile,
  segments = 5,
}: KeycapGeometryParams): THREE.BufferGeometry {
  const spec = KEYCAP_PROFILE_SPECS[profile];
  const topHalfD = d / 2 - spec.bottomInset - (0.5 - spec.bottomInset) * (1 - spec.topScale);
  const ringSpecs = buildKeycapRings(w, d, h, row, spec, topHalfD);

  const ringLength = 4 * (segments + 1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushRing = (rings: RingSpec[]): number => {
    const start = positions.length / 3;
    for (const ring of rings) {
      const pts = roundedRectRing(ring.hw, ring.hd, ring.radius, segments);
      for (const pt of pts) {
        let y = ring.y;
        if (ring.dishScale !== null) {
          y = ring.y - ring.dish * (1 - ring.dishScale * ring.dishScale);
        }
        y += ring.tilt * (-pt.z / Math.max(ring.topHalfD, 0.0001));
        positions.push(pt.x, y, pt.z);
        uvs.push(pt.x * 0.85 + 0.5, pt.z * 0.85 + 0.5);
      }
    }
    void ringLength;
    return start;
  };

  // Side profile rings from bottom to top shoulder; rings are stored as arrays
  // of individual rings so each band connects ring i to ring i+1.
  const ringStarts: number[] = [];
  for (const ring of ringSpecs.side) {
    ringStarts.push(pushRing([ring]));
  }
  // Top dish rings from the rim inward.
  for (const ring of ringSpecs.dish) {
    ringStarts.push(pushRing([ring]));
  }

  // Connect consecutive rings (works for both outward side walls and the
  // upward-facing dish when going from outer ring to inner ring).
  for (let r = 0; r < ringStarts.length - 1; r++) {
    const lower = ringStarts[r];
    const upper = ringStarts[r + 1];
    for (let i = 0; i < ringLength; i++) {
      const i1 = (i + 1) % ringLength;
      indices.push(lower + i, upper + i, lower + i1);
      indices.push(lower + i1, upper + i, upper + i1);
    }
  }

  // Top centre fan (inner dish ring → centre vertex, slightly lower).
  const innerRingStart = ringStarts[ringStarts.length - 1];
  const specInner = ringSpecs.dish[ringSpecs.dish.length - 1];
  const topCenter = positions.length / 3;
  const centerX = 0;
  const centerZ = 0;
  const centerY =
    -0 + (h / 2 - spec.dish) + rowTilt(spec.id, row) * (-centerZ / topHalfD);
  positions.push(centerX, centerY, centerZ);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringLength; i++) {
    const i1 = (i + 1) % ringLength;
    indices.push(innerRingStart + i, topCenter, innerRingStart + i1);
  }
  void specInner;

  // Closed bottom (facing down) so transparent/cutaway views never see through.
  const bottomRingStart = ringStarts[0];
  const bottomCenter = positions.length / 3;
  positions.push(0, -h / 2, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < ringLength; i++) {
    const i1 = (i + 1) % ringLength;
    indices.push(bottomRingStart + i, bottomRingStart + i1, bottomCenter);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function buildKeycapRings(
  w: number,
  d: number,
  h: number,
  row: number,
  spec: KeycapProfileSpec,
  topHalfD: number,
): { side: RingSpec[]; dish: RingSpec[] } {
  const tilt = rowTilt(spec.id, row);
  const bw = w / 2 - spec.bottomInset;
  const bd = d / 2 - spec.bottomInset;
  // Taper is a constant inset per side so wide keys keep their proportions.
  const taper = (0.5 - spec.bottomInset) * (1 - spec.topScale);
  const tw = Math.max(0.2, bw - taper);
  const td = Math.max(0.2, bd - taper);
  const rb = Math.min(spec.cornerRadius, bd * 0.48);
  const rt = Math.min(rb * 0.9, td * 0.6);

  const side: RingSpec[] = [
    // Bottom footprint (open face closed by the bottom fan).
    {
      hw: bw,
      hd: bd,
      radius: rb,
      y: -h / 2,
      tilt: 0,
      dishScale: null,
      topHalfD,
      dish: spec.dish,
    },
    // Lower lip: almost vertical, starts the taper.
    {
      hw: bw - taper * 0.16,
      hd: bd - taper * 0.16,
      radius: rb * 0.98,
      y: -h / 2 + Math.min(0.045, h * 0.12),
      tilt: tilt * 0.2,
      dishScale: null,
      topHalfD,
      dish: spec.dish,
    },
    // Shoulder where the skirt meets the rounded top edge.
    {
      hw: tw + 0.014,
      hd: td + 0.014,
      radius: rt * 1.08,
      y: h / 2 - 0.042,
      tilt,
      dishScale: null,
      topHalfD,
      dish: spec.dish,
    },
    // Top bevel outer rim.
    {
      hw: tw + 0.004,
      hd: td + 0.004,
      radius: rt * 1.02,
      y: h / 2 - 0.007,
      tilt,
      dishScale: null,
      topHalfD,
      dish: spec.dish,
    },
  ];

  // Dish rings: first ring is the rim edge at full top size (dishScale 1).
  const dishScales = [1, 0.82, 0.62, 0.42, 0.22, 0.08];
  const dish: RingSpec[] = dishScales.map((s) => ({
    hw: Math.max(tw * s, 0.004),
    hd: Math.max(td * s, 0.004),
    radius: Math.max(rt * s, 0.002),
    y: h / 2,
    tilt,
    dishScale: s,
    topHalfD,
    dish: spec.dish,
  }));

  return { side, dish };
}

/**
 * Legend plane geometry that follows the dished top surface of a sculpted
 * keycap. UVs point at one legend cell in the atlas. The returned plane is
 * meant to be rendered rotated `[-Math.PI / 2, 0, 0]` at the keycap origin.
 */
export function createSculptedLegendGeometry(
  rect: LegendRect,
  size: number,
  params: { w: number; d: number; h: number; row: number; profile: ProfileId },
  subdivisions = 4,
): THREE.PlaneGeometry {
  const geometry = new THREE.PlaneGeometry(size, size, subdivisions, subdivisions);
  const spec = KEYCAP_PROFILE_SPECS[params.profile];
  const bw = params.w / 2 - spec.bottomInset;
  const bd = params.d / 2 - spec.bottomInset;
  const taper = (0.5 - spec.bottomInset) * (1 - spec.topScale);
  const tw = Math.max(0.2, bw - taper);
  const td = Math.max(0.2, bd - taper);

  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = -position.getY(i);
    const y = keycapTopSurfaceY(x, z, spec, params.row, params.h, tw, td) + 0.004;
    // Plane is rotated -90° about X: local +Z becomes world +Y, local +Y becomes world -Z.
    position.setZ(i, y);
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, rect.u0 + u * (rect.u1 - rect.u0), rect.v0 + v * (rect.v1 - rect.v0));
  }
  position.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* Knurled rotary knob                                                        */
/* -------------------------------------------------------------------------- */

export type KnobGeometryOptions = {
  radius: number;
  height: number;
  /** Number of flutes around the grip. */
  ridges?: number;
  /** Radial segments around the knob. */
  segments?: number;
};

/**
 * Lathed knob with a chamfered base, deeply fluted grip, rounded shoulder and
 * a softly dished top face — built as one surface of revolution.
 */
export function createKnobGeometry({
  radius,
  height,
  ridges = 32,
  segments = 96,
}: KnobGeometryOptions): THREE.BufferGeometry {
  type KnobRing = { t: number; scale: number; knurl: number };
  // Profile from the bottom (t=0) over the fluted side to the top (t=1),
  // then inward across the slightly dished top face.
  const rings: KnobRing[] = [
    { t: 0.0, scale: 0.84, knurl: 0 },
    { t: 0.03, scale: 0.94, knurl: 0 },
    { t: 0.1, scale: 1.0, knurl: 0.55 },
    { t: 0.2, scale: 1.0, knurl: 1.0 },
    { t: 0.5, scale: 1.0, knurl: 1.0 },
    { t: 0.8, scale: 1.0, knurl: 1.0 },
    { t: 0.9, scale: 0.985, knurl: 0.5 },
    { t: 0.965, scale: 0.94, knurl: 0 },
    { t: 1.0, scale: 0.88, knurl: 0 },
    // Top face: pulled slightly down toward the centre for a soft dish.
    { t: 0.992, scale: 0.66, knurl: 0 },
    { t: 0.978, scale: 0.36, knurl: 0 },
    { t: 0.973, scale: 0.12, knurl: 0 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringLength = segments + 1; // duplicate seam vertex for clean UVs

  rings.forEach((ring, ringIndex) => {
    const baseRadius = radius * ring.scale;
    const knurlAmp = ring.knurl * radius * 0.05;
    for (let i = 0; i < ringLength; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const ridge = Math.cos(ridges * theta);
      const r = baseRadius + knurlAmp * ridge;
      positions.push(Math.cos(theta) * r, ring.t * height, Math.sin(theta) * r);
      uvs.push((i / segments) * 6, ring.t * 2 + ringIndex * 0.01);
    }
  });

  for (let r = 0; r < rings.length - 1; r++) {
    const lower = r * ringLength;
    const upper = (r + 1) * ringLength;
    for (let i = 0; i < segments; i++) {
      indices.push(lower + i, upper + i, lower + i + 1);
      indices.push(lower + i + 1, upper + i, upper + i + 1);
    }
  }

  // Close the top centre and the hidden bottom.
  const topRing = (rings.length - 1) * ringLength;
  const topCenter = positions.length / 3;
  positions.push(0, rings[rings.length - 1].t * height, 0);
  uvs.push(3, 1.9);
  for (let i = 0; i < segments; i++) {
    indices.push(topRing + i, topCenter, topRing + i + 1);
  }

  const bottomRing = 0;
  const bottomCenter = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(3, 0);
  for (let i = 0; i < segments; i++) {
    indices.push(bottomRing + i, bottomRing + i + 1, bottomCenter);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* Case shell, recessed top frame and seam ring                               */
/* -------------------------------------------------------------------------- */

export type CaseShapeId = "rounded" | "angular";

type OutlineTarget = Pick<
  THREE.Shape | THREE.Path,
  "moveTo" | "lineTo" | "quadraticCurveTo" | "closePath"
>;

/** Traces a rounded-rectangle or chamfered-rectangle outline into a shape/path. */
function traceOutline(
  target: OutlineTarget,
  hw: number,
  hd: number,
  shape: CaseShapeId,
  corner: number,
  cx = 0,
  cy = 0,
): void {
  if (shape === "angular") {
    const c = Math.max(0.001, Math.min(corner, hw * 0.45, hd * 0.45));
    target.moveTo(cx - hw + c, cy - hd);
    target.lineTo(cx + hw - c, cy - hd);
    target.lineTo(cx + hw, cy - hd + c);
    target.lineTo(cx + hw, cy + hd - c);
    target.lineTo(cx + hw - c, cy + hd);
    target.lineTo(cx - hw + c, cy + hd);
    target.lineTo(cx - hw, cy + hd - c);
    target.lineTo(cx - hw, cy - hd + c);
    target.closePath();
    return;
  }
  const r = Math.max(0.001, Math.min(corner, hw * 0.95, hd * 0.95));
  target.moveTo(cx - hw + r, cy - hd);
  target.lineTo(cx + hw - r, cy - hd);
  target.quadraticCurveTo(cx + hw, cy - hd, cx + hw, cy - hd + r);
  target.lineTo(cx + hw, cy + hd - r);
  target.quadraticCurveTo(cx + hw, cy + hd, cx + hw - r, cy + hd);
  target.lineTo(cx - hw + r, cy + hd);
  target.quadraticCurveTo(cx - hw, cy + hd, cx - hw, cy + hd - r);
  target.lineTo(cx - hw, cy - hd + r);
  target.quadraticCurveTo(cx - hw, cy - hd, cx - hw + r, cy - hd);
  target.closePath();
}

function scaleUvs(geometry: THREE.BufferGeometry, scale: number): void {
  const uv = geometry.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scale, uv.getY(i) * scale);
  }
  uv.needsUpdate = true;
}

/**
 * Extruded, beveled case slab. The outline is the top-view silhouette
 * (`shape` selects soft rounded corners or crisp chamfers), extruded upward
 * along +Y and centred on the origin. UVs are scaled world-space UVs so the
 * procedural maps tile in consistent units.
 */
export function createCaseShellGeometry({
  width,
  height,
  depth,
  shape,
  corner = 0.16,
  bevel = 0.03,
  uvScale = 0.28,
}: {
  width: number;
  height: number;
  depth: number;
  shape: CaseShapeId;
  corner?: number;
  bevel?: number;
  uvScale?: number;
}): THREE.BufferGeometry {
  const b = Math.min(bevel, height * 0.4);
  const shapePath = new THREE.Shape();
  traceOutline(shapePath, width / 2 - b, depth / 2 - b, shape, corner);
  const geometry = new THREE.ExtrudeGeometry(shapePath, {
    depth: Math.max(0.001, height - b * 2),
    bevelEnabled: b > 0,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: shape === "angular" ? 1 : 3,
    curveSegments: 8,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, b - height / 2, 0);
  scaleUvs(geometry, uvScale);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A rectangular ring (plate frame, seam band) with a rounded or chamfered
 * outer silhouette and a recess opening. `holeCenterY` is expressed in shape
 * coordinates (shape y maps to -world z relative to the mesh origin).
 */
export function createFrameRingGeometry({
  outerWidth,
  outerDepth,
  innerWidth,
  innerDepth,
  height,
  shape,
  corner = 0.14,
  innerCorner = 0.08,
  holeCenterX = 0,
  holeCenterY = 0,
  bevel = 0.015,
  uvScale = 0.28,
}: {
  outerWidth: number;
  outerDepth: number;
  innerWidth: number;
  innerDepth: number;
  height: number;
  shape: CaseShapeId;
  corner?: number;
  innerCorner?: number;
  holeCenterX?: number;
  holeCenterY?: number;
  bevel?: number;
  uvScale?: number;
}): THREE.BufferGeometry {
  const b = Math.min(bevel, height * 0.4);
  const outline = new THREE.Shape();
  traceOutline(outline, outerWidth / 2 - b, outerDepth / 2 - b, shape, corner);
  const hole = new THREE.Path();
  traceOutline(
    hole,
    Math.max(0.01, innerWidth / 2),
    Math.max(0.01, innerDepth / 2),
    shape,
    innerCorner,
    holeCenterX,
    holeCenterY,
  );
  outline.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: Math.max(0.001, height - b * 2),
    bevelEnabled: b > 0,
    bevelSize: b,
    bevelThickness: b,
    bevelSegments: shape === "angular" ? 1 : 2,
    curveSegments: 8,
    steps: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, b - height / 2, 0);
  scaleUvs(geometry, uvScale);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* Small utility geometries                                                   */
/* -------------------------------------------------------------------------- */

export function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segments = 4,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - r * 2),
    bevelEnabled: true,
    bevelSegments: segments,
    bevelSize: r * 0.5,
    bevelThickness: r * 0.5,
    curveSegments: segments,
    steps: 1,
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

/** A simple support key for caches (keeps call sites tidy). */
export type KeycapKeyInput = Pick<KeyboardKey, "code" | "w" | "h" | "row">;
