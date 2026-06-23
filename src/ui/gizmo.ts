import { mat3FromQuat } from "../math/matrix";
import type { Quat } from "../math/quaternion";

export const RING_RADIUS = 60;

export interface GizmoState {
  image: HTMLImageElement | null;
  imgW: number;
  imgH: number;
  quat: Quat;
  zoom: number; // viewport zoom; 1 = fit
}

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

  // Draw the layer image with the orthographic 2x2 about the canvas center.
  if (state.image && state.imgW && state.imgH) {
    const scale = Math.min((W * 0.7) / state.imgW, (H * 0.7) / state.imgH) * z;
    ctx.save();
    ctx.translate(cx, cy);
    // a=m[0] c=m[1] b=m[3] d=m[4]
    ctx.transform(m[0], m[3], m[1], m[4], 0, 0);
    ctx.scale(scale, scale);
    ctx.drawImage(state.image, -state.imgW / 2, -state.imgH / 2, state.imgW, state.imgH);
    ctx.restore();
  }

  // Axis arrows: project unit axes through R (orthographic: take x,y components).
  const L = 46 * z;
  const arrow = (vx: number, vy: number, color: string) => {
    const ex = cx + vx * L, ey = cy + vy * L;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, 4, 0, Math.PI * 2); ctx.fill();
  };
  arrow(m[0], m[3], "#ff4949");  // X axis -> column 0
  arrow(m[1], m[4], "#2aff78");  // Y axis -> column 1
  arrow(m[2], m[5], "#628fff");  // Z axis -> column 2

  // Z rotation ring.
  ctx.strokeStyle = "rgba(98,143,255,0.5)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, RING_RADIUS * z, 0, Math.PI * 2); ctx.stroke();
};
