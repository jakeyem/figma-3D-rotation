import { applyDrag } from "./arcball";
import { drawGizmo, RING_RADIUS, type GizmoState } from "./gizmo";
import { parseAngle, formatAngle } from "./fields";
import { zoomBy } from "./zoom";
import { identity, fromAxisAngle, fromEuler, toEuler, multiply, type Quat } from "../math/quaternion";
import type { UIToMain, MainToUI } from "../shared/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $("canvas") as HTMLCanvasElement;
const status = $("status");
const fields = $("fields");
const toggle = $("toggle");
const handle = $("resize-handle");
const fieldX = $("field-x") as HTMLInputElement;
const fieldY = $("field-y") as HTMLInputElement;
const fieldZ = $("field-z") as HTMLInputElement;

const state: GizmoState = { image: null, imgW: 0, imgH: 0, quat: identity(), zoom: 1 };

const post = (msg: UIToMain) => parent.postMessage({ pluginMessage: msg }, "*");

const rad2deg = (r: number) => (r * 180) / Math.PI;
const deg2rad = (d: number) => (d * Math.PI) / 180;

const syncFieldsFromQuat = () => {
  const e = toEuler(state.quat);
  fieldX.value = formatAngle(Math.round(rad2deg(e.rx) * 10) / 10);
  fieldY.value = formatAngle(Math.round(rad2deg(e.ry) * 10) / 10);
  fieldZ.value = formatAngle(Math.round(rad2deg(e.rz) * 10) / 10);
};

const render = () => drawGizmo(canvas, state);

const setQuat = (q: Quat) => {
  state.quat = q;
  syncFieldsFromQuat();
  render();
};

// --- Arcball drag on canvas body; Z ring drag near the (zoom-scaled) ring. ---
let dragging: "arc" | "z" | null = null;
let lastX = 0, lastY = 0, lastAngle = 0;

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const rect = canvas.getBoundingClientRect();
  const dx = ev.clientX - rect.left - rect.width / 2;
  const dy = ev.clientY - rect.top - rect.height / 2;
  const dist = Math.hypot(dx, dy);
  if (Math.abs(dist - RING_RADIUS * state.zoom) < 16) {
    dragging = "z";
    lastAngle = Math.atan2(dy, dx);
  } else {
    dragging = "arc";
    lastX = ev.clientX; lastY = ev.clientY;
  }
});

canvas.addEventListener("pointermove", (ev) => {
  if (!dragging) return;
  if (dragging === "arc") {
    const ddx = ev.clientX - lastX;
    const ddy = ev.clientY - lastY;
    lastX = ev.clientX; lastY = ev.clientY;
    setQuat(applyDrag(state.quat, ddx, ddy));
  } else {
    const rect = canvas.getBoundingClientRect();
    const ang = Math.atan2(ev.clientY - rect.top - rect.height / 2, ev.clientX - rect.left - rect.width / 2);
    const dAng = ang - lastAngle;
    lastAngle = ang;
    setQuat(multiply(fromAxisAngle([0, 0, 1], dAng), state.quat));
  }
});

const endDrag = () => { dragging = null; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// --- Zoom: +/- buttons and wheel/trackpad-pinch (preview only). ---
const applyZoom = (factor: number) => { state.zoom = zoomBy(state.zoom, factor); render(); };
$("zoom-in").addEventListener("click", () => applyZoom(1.2));
$("zoom-out").addEventListener("click", () => applyZoom(1 / 1.2));
canvas.addEventListener("wheel", (ev) => {
  ev.preventDefault();
  applyZoom(Math.exp(-ev.deltaY * 0.0015)); // pinch arrives as wheel + ctrlKey
}, { passive: false });

// --- # toggle: reveal/hide the precise-value fields. ---
toggle.addEventListener("click", () => {
  const hidden = fields.classList.toggle("hidden");
  toggle.classList.toggle("active", !hidden);
});

// --- Fields: rebuild quat from the three Euler values on commit. ---
const commitFields = () => {
  const x = parseAngle(fieldX.value);
  const y = parseAngle(fieldY.value);
  const z = parseAngle(fieldZ.value);
  if (x === null || y === null || z === null) { syncFieldsFromQuat(); return; }
  setQuat(fromEuler(deg2rad(x), deg2rad(y), deg2rad(z)));
};
for (const f of [fieldX, fieldY, fieldZ]) {
  f.addEventListener("change", commitFields);
  f.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") commitFields(); });
}

// --- Buttons ---
$("apply").addEventListener("click", () => post({ type: "APPLY", quat: state.quat }));
$("reset").addEventListener("click", () => {
  setQuat(identity());
  post({ type: "RESET" });
});

// --- Window resize: drag the corner grip; main calls figma.ui.resize. ---
const MIN_W = 320, MIN_H = 360, MAX_W = 1600, MAX_H = 1200;
let resizing = false, startX = 0, startY = 0, startW = 0, startH = 0;
handle.addEventListener("pointerdown", (ev) => {
  resizing = true;
  handle.setPointerCapture(ev.pointerId);
  startX = ev.clientX; startY = ev.clientY;
  startW = window.innerWidth; startH = window.innerHeight;
  ev.preventDefault();
});
handle.addEventListener("pointermove", (ev) => {
  if (!resizing) return;
  const w = Math.min(MAX_W, Math.max(MIN_W, Math.round(startW + ev.clientX - startX)));
  const h = Math.min(MAX_H, Math.max(MIN_H, Math.round(startH + ev.clientY - startY)));
  post({ type: "RESIZE", width: w, height: h });
});
const endResize = () => { resizing = false; };
handle.addEventListener("pointerup", endResize);
handle.addEventListener("pointercancel", endResize);

// Re-render whenever the canvas box changes (window resized via the grip).
new ResizeObserver(() => render()).observe(canvas);

// --- Messages from main ---
const setEnabled = (ok: boolean) => {
  status.classList.toggle("hidden", ok);
  ($("apply") as HTMLButtonElement).disabled = !ok;
  ($("reset") as HTMLButtonElement).disabled = !ok;
};

window.onmessage = (event: MessageEvent) => {
  const msg = event.data.pluginMessage as MainToUI;
  if (!msg) return;
  if (msg.type === "SELECTION") {
    const blob = new Blob([msg.imageBytes as Uint8Array<ArrayBuffer>], { type: "image/png" });
    const img = new Image();
    img.onload = () => {
      state.image = img; state.imgW = msg.width; state.imgH = msg.height;
      setQuat(identity()); // new node starts at its own baseline; resets fields + renders
      setEnabled(true);
    };
    img.src = URL.createObjectURL(blob);
  } else if (msg.type === "ERROR") {
    state.image = null; status.textContent = msg.message; setEnabled(false); render();
  }
};

post({ type: "REQUEST_SELECTION" });
syncFieldsFromQuat();
render();
