import { applyDrag } from "./arcball";
import { drawGizmo, AXIS_COLORS, type GizmoState, type Axis } from "./gizmo";
import { hitAxis } from "./handles";
import { parseAngle, formatAngle } from "./fields";
import { zoomBy } from "./zoom";
import { mat3FromQuat } from "../math/matrix";
import { identity, fromAxisAngle, fromEuler, toEuler, multiply, type Quat } from "../math/quaternion";
import type { UIToMain, MainToUI } from "../shared/messages";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $("canvas") as HTMLCanvasElement;
const status = $("status");
const fields = $("fields");
const toggle = $("toggle");
const handle = $("resize-handle");
const zoomPill = $("zoom");
const axisPill = $("axis-pill");
const axisPillLetter = $("axis-pill-letter");
const axisPillDeg = $("axis-pill-deg");
const anchorBtn = $("anchor-btn");
const anchorGrid = $("anchor-grid");
const fieldX = $("field-x") as HTMLInputElement;
const fieldY = $("field-y") as HTMLInputElement;
const fieldZ = $("field-z") as HTMLInputElement;

const state: GizmoState = {
  image: null, imgW: 0, imgH: 0, quat: identity(), zoom: 1,
  activeAxis: null, hoverAxis: null,
  anchor: { x: 0.5, y: 0.5 }, editingAnchor: false,
};

const post = (msg: UIToMain) => parent.postMessage({ pluginMessage: msg }, "*");

const rad2deg = (r: number) => (r * 180) / Math.PI;
const deg2rad = (d: number) => (d * Math.PI) / 180;
const AXIS_SENS = deg2rad(0.6); // radians of rotation per pixel dragged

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

// Pointer position relative to the gizmo (canvas) center, in CSS px.
const centerOffset = (ev: PointerEvent) => {
  const rect = canvas.getBoundingClientRect();
  return { dx: ev.clientX - rect.left - rect.width / 2, dy: ev.clientY - rect.top - rect.height / 2 };
};

// --- Anchor snap grid: 9 cells (corners / edges / center). ---
const SNAP_ICONS: Record<string, string> = {
  tl: '<path d="M13 5 H5 V13"/>', tr: '<path d="M5 5 H13 V13"/>',
  bl: '<path d="M13 13 H5 V5"/>', br: '<path d="M5 13 H13 V5"/>',
  v: '<path d="M9 4 V14"/>', h: '<path d="M4 9 H14"/>',
  sq: '<rect x="5" y="5" width="8" height="8" rx="1"/>',
};
const SNAP_CELLS: { x: number; y: number; icon: string }[] = [
  { x: 0, y: 0, icon: "tl" }, { x: 0.5, y: 0, icon: "v" }, { x: 1, y: 0, icon: "tr" },
  { x: 0, y: 0.5, icon: "h" }, { x: 0.5, y: 0.5, icon: "sq" }, { x: 1, y: 0.5, icon: "h" },
  { x: 0, y: 1, icon: "bl" }, { x: 0.5, y: 1, icon: "v" }, { x: 1, y: 1, icon: "br" },
];
const gridCells: HTMLButtonElement[] = SNAP_CELLS.map((cell) => {
  const btn = document.createElement("button");
  btn.className = "anchor-cell";
  btn.innerHTML = `<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SNAP_ICONS[cell.icon]}</svg>`;
  btn.addEventListener("click", () => {
    state.anchor = { x: cell.x, y: cell.y };
    render();
    updateGridActive();
  });
  anchorGrid.appendChild(btn);
  return btn;
});
const updateGridActive = () => {
  const eps = 0.001;
  SNAP_CELLS.forEach((cell, i) => {
    const on = Math.abs(cell.x - state.anchor.x) < eps && Math.abs(cell.y - state.anchor.y) < eps;
    gridCells[i].classList.toggle("active", on);
  });
};

// Map a pointer position to a normalized anchor on the flat, centered shape.
const setAnchorFromPointer = (ev: PointerEvent) => {
  if (!state.image || !state.imgW || !state.imgH) return;
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min((rect.width * 0.7) / state.imgW, (rect.height * 0.7) / state.imgH) * state.zoom;
  const { dx, dy } = centerOffset(ev);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  state.anchor = {
    x: clamp(0.5 + dx / (state.imgW * scale)),
    y: clamp(0.5 + dy / (state.imgH * scale)),
  };
  render();
  updateGridActive();
};

// --- Axis readout pill (top-right): axis letter + degree, colored per axis.
// Shown while hovering or dragging an axis; the zoom pill hides while it's up. ---
const axisAngleText = (axis: Axis): string => {
  const e = toEuler(state.quat);
  const deg = rad2deg(axis === "x" ? e.rx : axis === "y" ? e.ry : e.rz);
  return `${(Math.round(deg * 10) / 10).toFixed(1)}°`;
};

const showAxisPill = (axis: Axis) => {
  axisPillLetter.textContent = axis.toUpperCase();
  axisPillDeg.textContent = axisAngleText(axis);
  axisPill.style.background = AXIS_COLORS[axis];
  axisPill.classList.remove("hidden");
  zoomPill.classList.add("hidden");
};
const hideAxisPill = () => {
  axisPill.classList.add("hidden");
  zoomPill.classList.remove("hidden");
};

// --- Rotation interaction: per-axis grab, Z ring, or free arcball tumble. ---
let dragging: "arc" | "axis" | "anchor" | null = null;
let lastX = 0, lastY = 0, lastAngle = 0;

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  if (state.editingAnchor) {
    dragging = "anchor";
    setAnchorFromPointer(ev);
    return;
  }
  const { dx, dy } = centerOffset(ev);
  const axis = hitAxis(dx, dy, mat3FromQuat(state.quat), state.zoom);
  if (axis) {
    dragging = "axis";
    state.activeAxis = axis;
    state.hoverAxis = null;
    lastX = ev.clientX; lastY = ev.clientY;
    lastAngle = Math.atan2(dy, dx);
    showAxisPill(axis);
    render();
  } else {
    dragging = "arc";
    lastX = ev.clientX; lastY = ev.clientY;
  }
});

canvas.addEventListener("pointermove", (ev) => {
  if (dragging === "anchor") {
    setAnchorFromPointer(ev);
    return;
  }
  if (state.editingAnchor) return; // no hover/rotation while placing the anchor
  if (dragging === "arc") {
    const ddx = ev.clientX - lastX, ddy = ev.clientY - lastY;
    lastX = ev.clientX; lastY = ev.clientY;
    setQuat(applyDrag(state.quat, ddx, ddy));
    return;
  }
  if (dragging === "axis") {
    const axis = state.activeAxis as Axis;
    if (axis === "z") {
      const { dx, dy } = centerOffset(ev);
      const ang = Math.atan2(dy, dx);
      state.quat = multiply(fromAxisAngle([0, 0, 1], ang - lastAngle), state.quat);
      lastAngle = ang;
    } else {
      const ddx = ev.clientX - lastX, ddy = ev.clientY - lastY;
      lastX = ev.clientX; lastY = ev.clientY;
      const delta = (axis === "y" ? ddx : ddy) * AXIS_SENS;
      const unit: [number, number, number] = axis === "x" ? [1, 0, 0] : [0, 1, 0];
      state.quat = multiply(fromAxisAngle(unit, delta), state.quat);
    }
    syncFieldsFromQuat();
    showAxisPill(axis);
    render();
    return;
  }
  // Not dragging: hover detection for the axis callout.
  const { dx, dy } = centerOffset(ev);
  const axis = hitAxis(dx, dy, mat3FromQuat(state.quat), state.zoom);
  if (axis !== state.hoverAxis) {
    state.hoverAxis = axis;
    render();
  }
  if (axis) showAxisPill(axis);
  else hideAxisPill();
});

const endDrag = () => {
  dragging = null;
  state.activeAxis = null;
  hideAxisPill();
  render();
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerleave", () => {
  if (dragging) return;
  state.hoverAxis = null;
  hideAxisPill();
  render();
});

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

// --- Anchor button: toggle anchor-placement mode (+ snap grid). ---
anchorBtn.addEventListener("click", () => {
  state.editingAnchor = !state.editingAnchor;
  anchorBtn.classList.toggle("active", state.editingAnchor);
  anchorGrid.classList.toggle("hidden", !state.editingAnchor);
  state.activeAxis = null;
  state.hoverAxis = null;
  hideAxisPill();
  updateGridActive();
  render();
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
$("apply").addEventListener("click", () => post({ type: "APPLY", quat: state.quat, anchor: state.anchor }));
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
      state.anchor = msg.anchor; // restore this node's remembered anchor
      updateGridActive();
      setQuat(msg.quat); // restore this node's remembered rotation (identity if none)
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
