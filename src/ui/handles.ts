import { RING_RADIUS, ARROW_LEN, type Axis } from "./gizmo";

const HIT = 12;     // px tolerance to grab a handle
const MIN_T = 0.35; // only the outer part of an arrow grabs (center stays arcball)

// Distance from point (px,py) to the segment center→(ex,ey), plus the clamped
// projection parameter t in [0,1].
const segDist = (px: number, py: number, ex: number, ey: number): { d: number; t: number } => {
  const len2 = ex * ex + ey * ey;
  if (len2 < 1e-6) return { d: Math.hypot(px, py), t: 0 };
  let t = (px * ex + py * ey) / len2;
  t = Math.max(0, Math.min(1, t));
  return { d: Math.hypot(px - t * ex, py - t * ey), t };
};

// Which axis handle is under the pointer? dx,dy are pointer coords relative to the
// gizmo center (CSS px). m is the row-major 3x3 rotation matrix; zoom the viewport zoom.
// Arrows take priority; the Z ring is a fallback for Z. Returns null over empty body.
export const hitAxis = (dx: number, dy: number, m: number[], zoom: number): Axis | null => {
  const L = ARROW_LEN * zoom;
  const arrows: [Axis, number, number][] = [
    ["x", m[0] * L, m[3] * L],
    ["y", m[1] * L, m[4] * L],
    ["z", m[2] * L, m[5] * L],
  ];
  let best: Axis | null = null;
  let bestD = HIT;
  for (const [axis, ex, ey] of arrows) {
    const { d, t } = segDist(dx, dy, ex, ey);
    if (d < bestD && t > MIN_T) { best = axis; bestD = d; }
  }
  if (best) return best;
  if (Math.abs(Math.hypot(dx, dy) - RING_RADIUS * zoom) < HIT) return "z";
  return null;
};
