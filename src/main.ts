import type { UIToMain, MainToUI, Anchor } from "./shared/messages";
import { mat3FromQuat, linear2x2, affineAroundPivot, type Affine } from "./math/matrix";
import { identity, type Quat } from "./math/quaternion";

const ROTATION_KEY = "rotation";
const ANCHOR_KEY = "anchor";

// Read the rotation this plugin last applied to a node (identity if none/invalid).
const readRotation = (node: SceneNode): Quat => {
  const raw = node.getPluginData(ROTATION_KEY);
  if (!raw) return identity();
  try {
    const p = JSON.parse(raw);
    if (Array.isArray(p) && p.length === 4 && p.every((n) => typeof n === "number")) {
      return p as Quat;
    }
  } catch {
    // fall through
  }
  return identity();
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
    quat: readRotation(node),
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
    const m = linear2x2(mat3FromQuat(msg.quat));
    const pivotX = msg.anchor.x * baseline.width;
    const pivotY = msg.anchor.y * baseline.height;
    const next = affineAroundPivot(m, baseline.transform, pivotX, pivotY);
    node.relativeTransform = next as unknown as Transform;
    node.setPluginData(ROTATION_KEY, JSON.stringify(msg.quat)); // remember rotation
    node.setPluginData(ANCHOR_KEY, JSON.stringify(msg.anchor)); // remember anchor
    post({ type: "APPLIED" });
  } else if (msg.type === "RESET") {
    // Reset clears rotation only; the custom anchor is preserved.
    const node = getSingleSupported();
    if (node && baseline) {
      node.relativeTransform = baseline.transform as unknown as Transform;
      node.setPluginData(ROTATION_KEY, JSON.stringify(identity()));
    }
    post({ type: "APPLIED" });
  } else if (msg.type === "RESIZE") {
    figma.ui.resize(msg.width, msg.height);
  }
};

figma.on("selectionchange", () => { void sendSelection(); });
void sendSelection();
