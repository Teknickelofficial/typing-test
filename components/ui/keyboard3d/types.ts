export type ScreenPoint = {
  x: number;
  y: number;
};

export type KeyboardProjection = {
  /** Screen positions (CSS pixels inside the canvas) of each rotary knob. */
  knobs: ScreenPoint[];
  /** Screen positions of every key, keyed by KeyboardEvent.code. */
  keys: Record<string, ScreenPoint>;
};

/**
 * Tiny mutable mailbox shared between the DOM orbit handlers (outer
 * component) and the render loop (3D scene). The scene consumes dx/dy each
 * frame so drags never trigger React renders.
 */
export type OrbitInput = {
  dragging: boolean;
  dx: number;
  dy: number;
  moved: boolean;
};

export function createOrbitInput(): OrbitInput {
  return { dragging: false, dx: 0, dy: 0, moved: false };
}
