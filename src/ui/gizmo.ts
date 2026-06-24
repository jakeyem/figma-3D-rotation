import { mat3FromQuat } from "../math/matrix";
import type { Quat } from "../math/quaternion";

export const RING_RADIUS = 60;
export const ARROW_LEN = 46;

export type Axis = "x" | "y" | "z";

export const AXIS_COLORS: Record<Axis, string> = {
  x: "#ff5959",
  y: "#2aff78",
  z: "#86a9ff",
};

export interface GizmoState {
  image: HTMLImageElement | null;
  imgW: number;
  imgH: number;
  quat: Quat;
  zoom: number; // viewport zoom; 1 = fit
  activeAxis: Axis | null; // axis currently being dragged
  hoverAxis: Axis | null; // axis under the pointer (not dragging)
  anchor: { x: number; y: number }; // rotation pivot, normalized (0.5,0.5 = center)
  editingAnchor: boolean; // anchor-placement mode
}

// Fit scale that makes the image occupy ~70% of the viewport.
const fitScale = (W: number, H: number, imgW: number, imgH: number) =>
  Math.min((W * 0.7) / imgW, (H * 0.7) / imgH);

const drawCrosshair = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
  const r = 5, tick = 6;
  const stroke = (color: string, width: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x - r - tick, y); ctx.lineTo(x - r, y);
    ctx.moveTo(x + r, y); ctx.lineTo(x + r + tick, y);
    ctx.moveTo(x, y - r - tick); ctx.lineTo(x, y - r);
    ctx.moveTo(x, y + r); ctx.lineTo(x, y + r + tick);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = "round";
  stroke("rgba(0,0,0,0.45)", 3); // dark halo for contrast on any background
  stroke("#fff", 1.5);
  ctx.restore();
};

export const drawGizmo = (canvas: HTMLCanvasElement, state: GizmoState) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const cx = W / 2, cy = H / 2;
  const z = state.zoom || 1;
  const m = mat3FromQuat(state.quat); // row-major 3x3
  const ax = state.anchor?.x ?? 0.5, ay = state.anchor?.y ?? 0.5;
  const hasImage = !!(state.image && state.imgW && state.imgH);
  const scale = hasImage ? fitScale(W, H, state.imgW, state.imgH) * z : z;

  // Anchor-edit mode: show the shape flat & centered with a draggable crosshair.
  if (state.editingAnchor) {
    if (hasImage) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.drawImage(state.image!, -state.imgW / 2, -state.imgH / 2, state.imgW, state.imgH);
      ctx.restore();
      const hx = cx + (ax - 0.5) * state.imgW * scale;
      const hy = cy + (ay - 0.5) * state.imgH * scale;
      drawCrosshair(ctx, hx, hy);
    }
    return;
  }

  // Normal mode: rotate about the anchor, pinned at the canvas center.
  if (hasImage) {
    ctx.save();
    ctx.translate(cx, cy);
    // a=m[0] c=m[1] b=m[3] d=m[4]
    ctx.transform(m[0], m[3], m[1], m[4], 0, 0);
    ctx.scale(scale, scale);
    ctx.drawImage(state.image!, -ax * state.imgW, -ay * state.imgH, state.imgW, state.imgH);
    ctx.restore();
  }

  // Axis arrows: project unit axes through R (orthographic: take x,y components).
  // The active axis is emphasised; the other two dim while one is being dragged.
  const L = ARROW_LEN * z;
  const active = state.activeAxis;
  const hover = state.hoverAxis;
  const alphaFor = (axis: Axis) => (active && axis !== active ? 0.2 : 1);
  const emphasised = (axis: Axis) => axis === active || (!active && axis === hover);
  const arrow = (axis: Axis, vx: number, vy: number, color: string) => {
    const ex = cx + vx * L, ey = cy + vy * L;
    const big = emphasised(axis);
    const len = Math.hypot(ex - cx, ey - cy);
    ctx.globalAlpha = alphaFor(axis);
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = big ? 3 : 2;
    if (len < 1) {
      // Axis points (nearly) straight at the viewer — show a dot instead.
      ctx.beginPath(); ctx.arc(cx, cy, big ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    } else {
      const ux = (ex - cx) / len, uy = (ey - cy) / len; // unit direction
      const head = big ? 11 : 9, halfW = big ? 5 : 4;
      const bx = ex - ux * head, by = ey - uy * head; // base of arrowhead
      const px = -uy, py = ux; // perpendicular
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(bx + px * halfW, by + py * halfW);
      ctx.lineTo(bx - px * halfW, by - py * halfW);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  arrow("x", m[0], m[3], AXIS_COLORS.x);  // X axis -> column 0
  arrow("y", m[1], m[4], AXIS_COLORS.y);  // Y axis -> column 1
  arrow("z", m[2], m[5], AXIS_COLORS.z);  // Z axis -> column 2

  // Z rotation ring, with a directional arrowhead at the top (clockwise).
  const ringR = RING_RADIUS * z;
  ctx.globalAlpha = alphaFor("z");
  ctx.strokeStyle = "rgba(134,169,255,0.5)";
  ctx.lineWidth = emphasised("z") ? 3 : 2;
  ctx.beginPath(); ctx.arc(cx, cy, ringR, 0, Math.PI * 2); ctx.stroke();
  // tangential arrowhead at the top pointing clockwise (to the right)
  const tx = cx, ty = cy - ringR, hh = emphasised("z") ? 6 : 5;
  ctx.fillStyle = AXIS_COLORS.z;
  ctx.beginPath();
  ctx.moveTo(tx + hh + 2, ty);
  ctx.lineTo(tx - 2, ty - hh);
  ctx.lineTo(tx - 2, ty + hh);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
};
