import type { UIToMain, MainToUI, Anchor, EulerDeg } from "./shared/messages";
import { mat3FromQuat, linear2x2, affineAroundPivot, type Affine } from "./math/matrix";
import { fromEuler } from "./math/quaternion";

const ROTATION_KEY = "rotation";
const ANCHOR_KEY = "anchor";
const deg2rad = (d: number) => (d * Math.PI) / 180;

// Read the per-axis rotation this plugin last applied (zeros if none/invalid).
const readEuler = (node: SceneNode): EulerDeg => {
  const raw = node.getPluginData(ROTATION_KEY);
  if (raw) {
    try {
      const p = JSON.parse(raw);
      if (p && ["rx", "ry", "rz"].every((k) => typeof p[k] === "number")) {
        return { rx: p.rx, ry: p.ry, rz: p.rz };
      }
    } catch {
      // fall through
    }
  }
  return { rx: 0, ry: 0, rz: 0 };
};

// Read the remembered anchor (defaults to the exact center).
const readAnchor = (node: SceneNode): Anchor => {
  const raw = node.getPluginData(ANCHOR_KEY);
  if (raw) {
    try {
      const p = JSON.parse(raw);
      if (p && typeof p.x === "number" && typeof p.y === "number") return { x: p.x, y: p.y };
    } catch {
      // fall through
    }
  }
  return { x: 0.5, y: 0.5 };
};

const SUPPORTED = new Set([
  "RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "VECTOR", "LINE",
  "TEXT", "FRAME", "GROUP", "COMPONENT", "INSTANCE", "BOOLEAN_OPERATION",
]);

figma.showUI(__html__, { width: 460, height: 520 });

const post = (msg: MainToUI) => figma.ui.postMessage(msg);

interface Baseline { id: string; transform: Affine; width: number; height: number }
let baseline: Baseline | null = null;

const getSingleSupported = (): SceneNode | null => {
  const sel = figma.currentPage.selection;
  if (sel.length !== 1) return null;
  return SUPPORTED.has(sel[0].type) ? sel[0] : null;
};

const sendSelection = async () => {
  const node = getSingleSupported();
  if (!node) {
    baseline = null;
    post({ type: "ERROR", message: "Select a single shape or text layer." });
    return;
  }
  const stored = node.getPluginData("baseline");
  const t = node.relativeTransform as Affine;
  if (stored && JSON.parse(stored).id === node.id) {
    baseline = JSON.parse(stored) as Baseline;
  } else {
    baseline = { id: node.id, transform: t, width: node.width, height: node.height };
    node.setPluginData("baseline", JSON.stringify(baseline));
  }
  const bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
  post({
    type: "SELECTION",
    width: node.width,
    height: node.height,
    imageBytes: bytes,
    euler: readEuler(node),
    anchor: readAnchor(node),
  });
};

figma.ui.onmessage = async (msg: UIToMain) => {
  if (msg.type === "REQUEST_SELECTION") {
    await sendSelection();
  } else if (msg.type === "APPLY") {
    const node = getSingleSupported();
    if (!node || !baseline) {
      post({ type: "ERROR", message: "Select a single shape or text layer." });
      return;
    }
    const q = fromEuler(deg2rad(msg.euler.rx), deg2rad(msg.euler.ry), deg2rad(msg.euler.rz));
    const m = linear2x2(mat3FromQuat(q));
    const pivotX = msg.anchor.x * baseline.width;
    const pivotY = msg.anchor.y * baseline.height;
    const next = affineAroundPivot(m, baseline.transform, pivotX, pivotY);
    node.relativeTransform = next as unknown as Transform;
    node.setPluginData(ROTATION_KEY, JSON.stringify(msg.euler)); // remember rotation
    node.setPluginData(ANCHOR_KEY, JSON.stringify(msg.anchor)); // remember anchor
    post({ type: "APPLIED" });
  } else if (msg.type === "RESET") {
    // Reset clears rotation only; the custom anchor is preserved.
    const node = getSingleSupported();
    if (node && baseline) {
      node.relativeTransform = baseline.transform as unknown as Transform;
      node.setPluginData(ROTATION_KEY, JSON.stringify({ rx: 0, ry: 0, rz: 0 }));
    }
    post({ type: "APPLIED" });
  } else if (msg.type === "RESIZE") {
    figma.ui.resize(msg.width, msg.height);
  }
};

figma.on("selectionchange", () => { void sendSelection(); });
void sendSelection();
